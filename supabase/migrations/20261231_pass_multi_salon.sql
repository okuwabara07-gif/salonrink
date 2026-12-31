-- PASS（会員証）を、鶴見店以外のサロンでも使えるようにする（2026-12-31）
-- お客様は店頭QRから名前だけで登録できる。予約CSVや顧客名簿は要らない。

alter table public.pass_programs add column if not exists self_join boolean not null default false;
alter table public.pass_programs add column if not exists theme text not null default 'salon'
  check (theme in ('salon', 'evening', 'mirror'));
alter table public.pass_programs add column if not exists words jsonb not null default '{}'::jsonb
  check (jsonb_typeof(words) = 'object' and length(words::text) <= 1000);
comment on column public.pass_programs.self_join is 'true: お客様が名前だけで会員登録できる（顧客名簿との照合をしない店）';

-- 新しく登録した店には、推測されにくい店コードと会員証の設定を自動で用意する
alter table public.salons alter column salon_code set default ('s' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

create or replace function public.pass_setup_new_salon()
returns trigger language plpgsql security definer set search_path = 'public' as $$
begin
  insert into pass_programs (salon_id, enabled, self_join, points_enabled, auto_accrue, migration_bonus_points)
  values (new.id, true, true, false, false, 0)
  on conflict (salon_id) do nothing;
  return new;
end $$;
revoke all on function public.pass_setup_new_salon() from public, anon, authenticated;
drop trigger if exists pass_setup_new_salon on public.salons;
create trigger pass_setup_new_salon after insert on public.salons
  for each row execute function public.pass_setup_new_salon();

-- 名前だけの会員登録。LINEで本人確認ができた人だけ（アプリ版の番号は不可）
create or replace function public.pass_join(p_salon_id uuid, p_line_user_id text, p_name text)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare v_cid uuid; v_name text := left(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'), '^[[:space:]　]+|[[:space:]　]+$', '', 'g'), 60);
begin
  if p_line_user_id !~ '^U[0-9a-f]{32}$' then return jsonb_build_object('linked', false, 'reason', 'missing_params'); end if;
  -- 同じ人が続けて押しても、お客様が二重に増えないようにする
  perform pg_advisory_xact_lock(hashtextextended(p_salon_id::text || p_line_user_id, 0));
  select customer_id into v_cid from line_customer_links
   where salon_id = p_salon_id and line_user_id = p_line_user_id and customer_id is not null limit 1;
  if v_cid is not null then
    return jsonb_build_object('linked', true, 'method', 'existing', 'customer_id', v_cid, 'balance', 0, 'migration_points', 0);
  end if;
  if not exists (select 1 from pass_programs where salon_id = p_salon_id and enabled and self_join) then
    return jsonb_build_object('linked', false, 'reason', 'not_available');
  end if;
  if v_name = '' then return jsonb_build_object('linked', false, 'reason', 'missing_params'); end if;
  if (select count(*) from line_customer_links where line_user_id = p_line_user_id and linked_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('linked', false, 'reason', 'too_many');
  end if;
  insert into customers (salon_id, name) values (p_salon_id, v_name) returning id into v_cid;
  perform pass_link_apply(p_salon_id, p_line_user_id, v_cid);
  return jsonb_build_object('linked', true, 'method', 'join', 'customer_id', v_cid, 'balance', 0, 'migration_points', 0);
end $$;
revoke all on function public.pass_join(uuid, text, text) from public, anon, authenticated;
grant execute on function public.pass_join(uuid, text, text) to service_role;
