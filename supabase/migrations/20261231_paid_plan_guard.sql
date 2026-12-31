-- 有料プランの抜け道をふさぐ（2026-12-31）
-- お店側のログインから、プラン・決済の番号・追加機能・AIの利用回数を書き換えられないようにする。
-- サーバー（service_role）と管理作業はこれまでどおり書き込める。

create or replace function public.guard_salon_billing_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.plan := 'free';
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.trial_ends_at := null;
  else
    new.plan := old.plan;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.trial_ends_at := old.trial_ends_at;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_salon_billing_columns on public.salons;
create trigger guard_salon_billing_columns
  before insert or update on public.salons
  for each row execute function public.guard_salon_billing_columns();

revoke insert, update, delete, truncate on public.salon_addons from anon, authenticated;
revoke insert, update, delete, truncate on public.ai_usage from anon, authenticated;

-- 事前カウンセリングの分析とカルテの作り直しが、利用回数に数えられていなかった
alter table public.ai_usage drop constraint if exists ai_usage_api_type_check;
alter table public.ai_usage add constraint ai_usage_api_type_check
  check (api_type in ('customer_summary','communication_script','allergy_warning','next_recommendation','pre_counseling_analysis','karte_regenerate'));
