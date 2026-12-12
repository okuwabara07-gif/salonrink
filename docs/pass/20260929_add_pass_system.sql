-- SalonRink PASS: Digital Membership & Points System
-- Created: 2026-09-29
-- Target: キレイ鶴見店 (pilot) → all SalonRink salons (free tier)

-- ============================================================================
-- 1. ADD COLUMNS TO EXISTING TABLES
-- ============================================================================

alter table customers
  add column hpb_customer_no text,          -- SALON BOARD customer number
  add column first_visit_at timestamptz;   -- for historical tracking

create unique index on customers (salon_id, hpb_customer_no)
  where hpb_customer_no is not null;

alter table hpb_reservations
  add column customer_id uuid references customers(id),
  add column hpb_customer_no text,
  add column checkout_status text default 'reserved'
    check (checkout_status in ('reserved','checked_out','cancelled','no_show')),
  add column paid_amount integer,            -- tax-inclusive ¥
  add column checked_out_at timestamptz,
  add column menu_lines jsonb,               -- [{name, price, kind: 'service'|'retail'|'reward'}]
  add column booked_at timestamptz,          -- when reservation was made (for next-booking bonus)
  add column pending_bonus boolean default false; -- whether this booking qualifies for +2P on visit

alter table staff
  add column auth_user_id uuid unique;

alter table consult_memos
  add column salon_id uuid references salons(id),
  add column reservation_id uuid references hpb_reservations(id),
  add column choice text;  -- 'same' | 'brighter' | 'gray_concern' | 'photo'

-- ============================================================================
-- 2. CREATE NEW TABLES
-- ============================================================================

-- Salon-level PASS configuration (キレイ defaults baked in)
create table pass_programs (
  salon_id          uuid primary key references salons(id),
  enabled           boolean not null default false,
  yen_per_point     integer not null default 1000,
  next_booking_bonus integer not null default 2,        -- points awarded
  expiry_months     integer not null default 12,        -- from last visit
  include_retail    boolean not null default true,      -- point accrual includes product sales
  retail_discount_pct integer,                          -- future: member product discount (null = none)
  auto_accrue       boolean not null default false,     -- true only if HPB sync includes checkout data
  paper_stamp_rate  numeric not null default 1,         -- paper stamp 1 = 1 point
  updated_at        timestamptz default now()
);
alter table pass_programs enable row level security;
create policy pass_programs_salon_select on pass_programs for select
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid())
         or exists (select 1 from salons where id = salon_id and public));

-- Reward tiers (25P standard TR / 50P premium TR)
create table pass_rewards (
  id               uuid primary key default gen_random_uuid(),
  salon_id         uuid not null references salons(id),
  name             text not null,
  points_required  integer not null,
  hpb_menu_keyword text not null,   -- SALON BOARD menu name to match for auto-deduct
  active           boolean default true,
  sort_order       integer default 0,
  created_at       timestamptz default now()
);
alter table pass_rewards enable row level security;
create policy pass_rewards_salon_select on pass_rewards for select
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid())
         or exists (select 1 from salons where id = salon_id and public));

-- Append-only points ledger (all point transactions)
create table pass_point_events (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null references salons(id),
  customer_id    uuid not null references customers(id),
  delta          integer not null,
  reason         text not null check (reason in
                   ('purchase','next_booking_bonus','redeem','migration','adjust','expire')),
  reservation_id uuid references hpb_reservations(id),  -- which visit this pertains to
  source_reservation_id uuid references hpb_reservations(id), -- for bonus: the prior visit that triggered it
  reward_id      uuid references pass_rewards(id),      -- if reason='redeem'
  amount_yen     integer,                               -- for audit: original purchase amount
  note           text,
  created_by     text not null default 'system',
  created_at     timestamptz default now()
);
alter table pass_point_events enable row level security;
create policy pass_point_events_client_select on pass_point_events for select
  using (customer_id = (select customer_id from line_customer_links where line_user_id = auth.jwt()->>'sub'));
create policy pass_point_events_staff_select on pass_point_events for select
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid()));

-- Unique constraint: prevent double-accrual of purchase/bonus from same visit
create unique index pass_point_events_once
  on pass_point_events (reservation_id, reason)
  where reservation_id is not null and reason in ('purchase', 'next_booking_bonus');

-- Staff-only: formulation notes (NEVER exposed to clients)
create table pass_chemical_notes (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null references salons(id),
  customer_id    uuid not null references customers(id),
  reservation_id uuid references hpb_reservations(id),
  visited_on     date not null,
  service_type   text,          -- 'retouch' | 'full' | 'highlight' etc
  formula        jsonb,         -- [{maker, product, shade, ratio, grams}]
  oxidant_pct    numeric,
  process_min    integer,
  heat           boolean,
  root_growth_cm numeric,
  gray_ratio     integer,
  scalp_note     text,
  finish         text,          -- '◎' | '○' | '△'
  handover       text,          -- notes for next visit
  patch_test_on  date,
  color_label    text,          -- CLIENT-FACING ONLY (e.g., 'ダークブラウン')
  source         text not null check (source in ('carry_over','edited','migration')),
  updated_by     uuid,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);
alter table pass_chemical_notes enable row level security;
create policy pass_chemical_notes_staff_select on pass_chemical_notes for select
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid()));
create policy pass_chemical_notes_staff_modify on pass_chemical_notes for update
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid()));
-- Clients NEVER see this table

-- Unique constraint: one formulation record per reservation (staff can edit in place)
create unique index on pass_chemical_notes (reservation_id)
  where reservation_id is not null;

-- Registration tokens (QR → instant link, or manual name+phone lookup)
create table pass_link_tokens (
  token       text primary key,     -- random 32-char
  salon_id    uuid not null references salons(id),
  customer_id uuid not null references customers(id),
  expires_at  timestamptz not null, -- 30 min from issue
  used_at     timestamptz,
  used_by     text                  -- line_user_id on successful use
);

-- Paper card → digital migration (OCR staging)
create table pass_migrations (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id),
  image_path   text not null,       -- Supabase Storage: pass-migrations/{salon_id}/{uuid}.jpg
  extracted    jsonb,               -- {name, stamp_count, chemistry_history, confidence_score}
  confidence   numeric,
  customer_id  uuid references customers(id), -- once matched/approved
  status       text default 'pending'
    check (status in ('pending','needs_review','approved','rejected')),
  reviewed_by  uuid references staff(id),
  reviewed_at  timestamptz,
  created_at   timestamptz default now()
);
alter table pass_migrations enable row level security;
create policy pass_migrations_staff_select on pass_migrations for select
  using (salon_id in (select salon_id from staff where auth_user_id = auth.uid()));

-- ============================================================================
-- 3. AGGREGATE VIEW: Client-safe balance snapshot
-- ============================================================================

create or replace view pass_balances as
select
  c.salon_id,
  c.id as customer_id,
  coalesce(sum(e.delta), 0) as balance,
  c.last_visit,
  (c.last_visit + (p.expiry_months||' months')::interval)::date as expires_on,
  exists (
    select 1 from hpb_reservations r
    where r.customer_id = c.id
      and r.pending_bonus = true
      and r.checkout_status = 'reserved'
  ) as has_pending_bonus
from customers c
join pass_programs p on p.salon_id = c.salon_id and p.enabled
left join pass_point_events e on e.customer_id = c.id and e.created_at <= now()
group by c.salon_id, c.id, c.last_visit, p.expiry_months;

-- ============================================================================
-- 4. SEED DATA: キレイ鶴見店 PASS Configuration
-- ============================================================================

-- Assuming salon_id = existing キレイ鶴見店 UUID (verify before applying to prod)
-- INSERT INTO pass_programs (salon_id, enabled, yen_per_point, next_booking_bonus, expiry_months, include_retail, auto_accrue, paper_stamp_rate)
-- VALUES ((select id from salons where name like '%鶴見%' and name like '%キレイ%' limit 1), true, 1000, 2, 12, true, false, 1)
-- ON CONFLICT (salon_id) DO UPDATE SET enabled = true;

-- INSERT INTO pass_rewards (salon_id, name, points_required, hpb_menu_keyword, sort_order)
-- SELECT id, 'スタンダードトリートメント', 25, '【PASS交換】スタンダードTR', 1
-- FROM salons WHERE name like '%鶴見%' and name like '%キレイ%'
-- ON CONFLICT DO NOTHING;

-- INSERT INTO pass_rewards (salon_id, name, points_required, hpb_menu_keyword, sort_order)
-- SELECT id, '髪質改善トリートメント', 50, '【PASS交換】髪質改善TR', 2
-- FROM salons WHERE name like '%鶴見%' and name like '%キレイ%'
-- ON CONFLICT DO NOTHING;
