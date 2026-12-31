-- 誰でも読めた運営用の表を閉じる（画面・APIからの利用なしを確認済み。サーバー側は service_role で読める）
drop policy if exists "Public read revenues" on public.revenues;
drop policy if exists "Public read costs" on public.costs;
drop policy if exists "Public read alerts" on public.alerts;
drop policy if exists "Public read sites" on public.affiliate_sites;
drop policy if exists "Public read site_health" on public.site_health;
drop policy if exists "allow_read_invite_codes" on public.invite_codes;
drop policy if exists "Everyone can view articles" on public.articles_queue;

-- 使われていない会議用の表への、誰でもの書き込みと読み取りを止める
drop policy if exists mtg_threads_insert on public.mtg_threads;
drop policy if exists mtg_threads_read on public.mtg_threads;
drop policy if exists mtg_messages_insert on public.mtg_messages;
drop policy if exists mtg_messages_read on public.mtg_messages;

-- 有料オプションとAIの使用回数は、サロン側から書き換えさせない（書き込みはサーバーだけ）
drop policy if exists "Salon owners can insert own addons" on public.salon_addons;
drop policy if exists "Salon owners can update own addons" on public.salon_addons;
drop policy if exists "Salon owners can manage own addons" on public.salon_addons;
drop policy if exists ai_usage_insert_own on public.ai_usage;
drop policy if exists ai_usage_update_own on public.ai_usage;

-- カルテ写真は、自分のフォルダにだけ置ける・消せる
drop policy if exists "Authenticated users can delete karte photos" on storage.objects;
drop policy if exists "Authenticated users can upload karte photos" on storage.objects;
create policy "karte photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'karte-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "karte photos delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'karte-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
update storage.buckets
  set file_size_limit = 15728640,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif']
  where id = 'karte-photos';

-- 会員証の表：権限が無く、設定・施術メモ・集計の画面が403になっていた。行の制限（自分の店だけ）はそのまま
revoke all on public.pass_programs, public.pass_rewards, public.pass_chemical_notes, public.pass_point_events from anon, authenticated;
grant select, insert, update, delete on public.pass_programs, public.pass_rewards, public.pass_chemical_notes to authenticated;
grant select on public.pass_point_events to authenticated;
grant all on public.pass_programs, public.pass_rewards, public.pass_chemical_notes, public.pass_point_events to service_role;
