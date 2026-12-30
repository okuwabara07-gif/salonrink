-- 会員証の登録：漢字の名前で照合し、見つからない申し込みは店で確認できるように残す
create table if not exists public.pass_link_requests (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references public.salons(id) on delete cascade,
  line_user_id text not null,
  name         text not null,
  phone4       text not null,
  status       text not null default 'pending' check (status in ('pending','linked','rejected')),
  customer_id  uuid references public.customers(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create unique index if not exists pass_link_requests_open on public.pass_link_requests (salon_id, line_user_id) where status = 'pending';
alter table public.pass_link_requests enable row level security;
drop policy if exists pass_link_requests_staff_read on public.pass_link_requests;
create policy pass_link_requests_staff_read on public.pass_link_requests for select to authenticated
  using (salon_id in (select public.pass_my_salon_ids()));
revoke all on public.pass_link_requests from anon, authenticated;
grant select on public.pass_link_requests to authenticated;
grant all on public.pass_link_requests to service_role;

-- 総当たりを止めるための記録（7日で消す）。ポリシーなし＝サーバーだけが読める
create table if not exists public.pass_link_attempts (
  id           bigint generated always as identity primary key,
  salon_id     uuid not null references public.salons(id) on delete cascade,
  line_user_id text not null,
  name_key     text not null,
  created_at   timestamptz not null default now()
);
create index if not exists pass_link_attempts_recent on public.pass_link_attempts (salon_id, created_at);
alter table public.pass_link_attempts enable row level security;
revoke all on public.pass_link_attempts from anon, authenticated;
grant all on public.pass_link_attempts to service_role;

create or replace function public.pass_name_key(t text) returns text
language sql immutable set search_path to 'public' as $$
  select translate(translate(lower(regexp_replace(normalize(coalesce(t,''), NFKC), '[[:space:]　・]+', '', 'g')),
    '髙﨑邊邉濵濱齋齊斎澤廣眞惠嶋嶌櫻國瀨德', '高崎辺辺浜浜斉斉斉沢広真恵島島桜国瀬徳'),
    'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろゎわゐゑをんゔ',
    'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロヮワヰヱヲンヴ')
$$;

create or replace function public.pass_link_apply(p_salon_id uuid, p_line_user_id text, p_customer_id uuid) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_bonus integer;
begin
  insert into line_customer_links (line_user_id, salon_id, customer_id, linked_at)
  values (p_line_user_id, p_salon_id, p_customer_id, now())
  on conflict (line_user_id, salon_id) do update set customer_id = excluded.customer_id, linked_at = now()
    where line_customer_links.customer_id is null;
  if p_line_user_id not like 'app:%' then
    update customers set line_user_id = p_line_user_id
     where id = p_customer_id and line_user_id is null
       and not exists (select 1 from customers o where o.line_user_id = p_line_user_id);
  end if;
  update pass_link_requests set status = 'linked', customer_id = p_customer_id, resolved_at = now(), updated_at = now()
   where salon_id = p_salon_id and line_user_id = p_line_user_id and status = 'pending';
  select coalesce(migration_bonus_points, 0) into v_bonus from pass_programs where salon_id = p_salon_id and enabled and points_enabled;
  if coalesce(v_bonus, 0) > 0 and not exists (select 1 from pass_point_events where customer_id = p_customer_id and reason = 'migration') then
    insert into pass_point_events (salon_id, customer_id, delta, reason, note)
    values (p_salon_id, p_customer_id, v_bonus, 'migration', '紙カードからの移行特典');
    return v_bonus;
  end if;
  return 0;
end $$;
revoke all on function public.pass_link_apply(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.pass_link_apply(uuid, text, uuid) to service_role;

create or replace function public.pass_link(p_salon_id uuid, p_line_user_id text, p_token text default null, p_kana text default null, p_phone4 text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_cid uuid; v_n integer; v_method text; v_bal integer; v_granted integer; v_key text; v_reason text;
begin
  select customer_id into v_cid from line_customer_links
   where salon_id = p_salon_id and line_user_id = p_line_user_id and customer_id is not null order by linked_at desc limit 1;
  if v_cid is not null then
    select coalesce(sum(delta),0) into v_bal from pass_point_events where customer_id = v_cid;
    return jsonb_build_object('linked', true, 'method', 'existing', 'balance', v_bal, 'migration_points', 0);
  end if;

  if p_token is not null then
    update pass_link_tokens set used_at = now(), used_by = p_line_user_id
     where token = p_token and salon_id = p_salon_id and used_at is null and expires_at > now()
    returning customer_id into v_cid;
    if v_cid is null then return jsonb_build_object('linked', false, 'reason', 'token_invalid'); end if;
    v_method := 'token';
  else
    v_key := pass_name_key(p_kana);
    if v_key = '' or coalesce(p_phone4,'') !~ '^[0-9]{4}$' then return jsonb_build_object('linked', false, 'reason', 'missing_params'); end if;
    delete from pass_link_attempts where created_at < now() - interval '7 days';
    if (select count(*) from pass_link_attempts where salon_id = p_salon_id and created_at > now() - interval '1 day'
          and (line_user_id = p_line_user_id or name_key = v_key)) >= 8 then
      return jsonb_build_object('linked', false, 'reason', 'too_many');
    end if;
    insert into pass_link_attempts (salon_id, line_user_id, name_key) values (p_salon_id, p_line_user_id, v_key);

    select count(*), min(id::text)::uuid into v_n, v_cid from customers
     where salon_id = p_salon_id
       and right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 4) = p_phone4
       and v_key in (pass_name_key(name), pass_name_key(kana));
    v_reason := case when v_n = 0 then 'not_found' when v_n > 1 then 'ambiguous' end;
    -- すでに別の方が登録済みの会員は、自動ではつながず店で確認する
    if v_reason is null and p_line_user_id not like 'app:%' and exists (
        select 1 from line_customer_links where salon_id = p_salon_id and customer_id = v_cid and line_user_id not like 'app:%') then
      v_reason := 'not_found';
    end if;
    if v_reason is not null then
      insert into pass_link_requests (salon_id, line_user_id, name, phone4)
      values (p_salon_id, p_line_user_id, left(btrim(p_kana), 60), p_phone4)
      on conflict (salon_id, line_user_id) where status = 'pending'
      do update set name = excluded.name, phone4 = excluded.phone4, updated_at = now();
      return jsonb_build_object('linked', false, 'reason', v_reason, 'requested', true);
    end if;
    v_method := 'manual';
  end if;

  v_granted := pass_link_apply(p_salon_id, p_line_user_id, v_cid);
  select coalesce(sum(delta),0) into v_bal from pass_point_events where customer_id = v_cid;
  return jsonb_build_object('linked', true, 'method', v_method, 'customer_id', v_cid, 'balance', v_bal, 'migration_points', v_granted);
end $$;
revoke all on function public.pass_link(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.pass_link(uuid, text, text, text, text) to service_role;

-- 店の画面から：お客様を選んでつなぐ（p_customer_id が null なら見送り）
create or replace function public.pass_link_request_resolve(p_request_id uuid, p_customer_id uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  select * into r from pass_link_requests where id = p_request_id and status = 'pending' for update;
  if r.id is null or auth.uid() is null or r.salon_id not in (select pass_my_salon_ids()) then raise exception 'request_not_found'; end if;
  if p_customer_id is null then
    update pass_link_requests set status = 'rejected', resolved_at = now(), updated_at = now() where id = r.id;
    return jsonb_build_object('status', 'rejected');
  end if;
  if not exists (select 1 from customers where id = p_customer_id and salon_id = r.salon_id) then raise exception 'customer_not_found'; end if;
  return jsonb_build_object('status', 'linked', 'migration_points', pass_link_apply(r.salon_id, r.line_user_id, p_customer_id));
end $$;
revoke all on function public.pass_link_request_resolve(uuid, uuid) from public, anon;
grant execute on function public.pass_link_request_resolve(uuid, uuid) to authenticated;
