-- CSVで後から入れた予約は、取り込んだ日を「予約した日」とみなさない（次回予約ボーナスの誤付与を防ぐ）
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.pass_flag_next_bookings(uuid)'::regprocedure) into d;
  if position('csv' in d) = 0 then
    n := replace(d, 'and n.bonus_source_id is null', E'and n.bonus_source_id is null\n       and (n.booked_at is not null or coalesce(n.raw_data->>''source'','''') <> ''csv'')');
    if n = d then raise exception 'pass_flag_next_bookings: 想定の行が見つかりません'; end if;
    execute n;
  end if;
end $$;
