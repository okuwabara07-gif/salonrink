-- お客様向けLINEの自動返信（店ごとの案内先と、送った記録）
create table if not exists public.line_auto_reply_settings (
  salon_id uuid primary key references public.salons(id) on delete cascade,
  enabled boolean not null default false,
  links jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.line_auto_reply_settings enable row level security;
revoke all on public.line_auto_reply_settings from anon, authenticated;
grant all on public.line_auto_reply_settings to service_role;

-- 本文は残さない。二重返信と、会話の途中での割り込みを防ぐためだけに使う
create table if not exists public.line_inbound_log (
  event_id text primary key,
  salon_id uuid not null references public.salons(id) on delete cascade,
  line_user_id text not null,
  topic text not null,
  replied boolean not null default false,
  notified boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists line_inbound_log_user on public.line_inbound_log (salon_id, line_user_id, created_at desc);
alter table public.line_inbound_log enable row level security;
revoke all on public.line_inbound_log from anon, authenticated;
grant all on public.line_inbound_log to service_role;
