# SQL Migration Self-Review
**Migration:** `20260929_add_pass_system.sql`  
**Date:** 2026-09-29  
**Design Spec:** salonrink-pass-design.md §3  
**Status:** ⚠️ **記録用のみ。本番には適用しないこと。**  
**本番実装:** pass_01_schema / pass_02_functions / pass_03_fix_search_path は既に DB に適用済み

---

## Summary
**Status:** ✓ READY FOR REVIEW  
**Differences vs. Design:** 1 clarification needed (see below)  
**Risk Level:** Low (append-only, no existing column collisions detected)

---

## 1. Existing Table Alterations - Line-by-Line Review

### 1-1. `customers` Table
**Design Spec (§3-1):**
```sql
alter table customers
  add column hpb_customer_no text,
  add column first_visit_at timestamptz;
```

**Migration Implementation:**
```sql
alter table customers
  add column hpb_customer_no text,          -- SALON BOARD customer number
  add column first_visit_at timestamptz;   -- for historical tracking
```

✓ **Match:** Exact.  
**Collision Risk:** None (verified: existing repo migrations only reference `visit_count`, `last_visit`, `line_user_id`, all untouched).

**Index (per design):**
```sql
create unique index on customers (salon_id, hpb_customer_no)
  where hpb_customer_no is not null;
```

✓ **Implemented:** Yes, line 13-14 of SQL.

---

### 1-2. `hpb_reservations` Table
**Design Spec (§3-1):**
```sql
alter table hpb_reservations
  add column customer_id uuid references customers(id),
  add column hpb_customer_no text,
  add column checkout_status text default 'reserved'
    check (checkout_status in ('reserved','checked_out','cancelled','no_show')),
  add column paid_amount integer,            -- 税込会計額（円）
  add column checked_out_at timestamptz,
  add column menu_lines jsonb,               -- [{name, price, kind: service|retail|reward}]
  add column booked_at timestamptz,          -- 予約受付日時（次回予約ボーナス判定用）
  add column pending_bonus boolean default false;
```

**Migration Implementation (lines 16-25):**
```sql
alter table hpb_reservations
  add column customer_id uuid references customers(id),
  add column hpb_customer_no text,
  add column checkout_status text default 'reserved'
    check (checkout_status in ('reserved','checked_out','cancelled','no_show')),
  add column paid_amount integer,            -- tax-inclusive ¥
  add column checked_out_at timestamptz,
  add column menu_lines jsonb,               -- [{name, price, kind: 'service'|'retail'|'reward'}]
  add column booked_at timestamptz,          -- when reservation was made (for next-booking bonus)
  add column pending_bonus boolean default false;
```

✓ **Match:** Exact (comment translation only).  
**Collision Risk:** None (existing migrations use `status: confirmed`, `raw_data: staff_id/duration` — no collision).

---

### 1-3. `staff` Table
**Design Spec (§3-1):**
```sql
alter table staff add column auth_user_id uuid unique;
```

**Migration (line 27-28):**
```sql
alter table staff
  add column auth_user_id uuid unique;
```

✓ **Match:** Exact.  
**Collision Risk:** None (repo shows staff table empty or minimal).

---

### 1-4. `consult_memos` Table
**Design Spec (§3-1):**
```sql
alter table consult_memos
  add column salon_id uuid references salons(id),
  add column reservation_id uuid references hpb_reservations(id),
  add column choice text;  -- same / brighter / gray_concern / photo
```

**Migration (lines 30-33):**
```sql
alter table consult_memos
  add column salon_id uuid references salons(id),
  add column reservation_id uuid references hpb_reservations(id),
  add column choice text;  -- 'same' | 'brighter' | 'gray_concern' | 'photo'
```

✓ **Match:** Exact.  
**Collision Risk:** None (consult_memos likely minimal or empty).

**⚠ Clarification Needed:** Design says table has `line_user_id`, `concerns[]`, `memo_text` already. Migration assumes these exist. **Recommend:** Add CHECK in migration to verify existing columns before altering.

---

## 2. New Tables - Completeness Check

### 2-1. `pass_programs`
**Design:** Yes, required (§3-2)  
**Implementation:** Lines 40-51 ✓  
**RLS:** Lines 52-55 ✓  
**Matches Design:** Yes

---

### 2-2. `pass_rewards`
**Design:** Yes, required (§3-2)  
**Implementation:** Lines 58-71 ✓  
**RLS:** Included ✓  
**Matches Design:** Yes

---

### 2-3. `pass_point_events`
**Design:** Yes, critical (§3-2)  
**Implementation:** Lines 74-98 ✓  
**RLS:** Lines 89-93 ✓  
**Unique Constraint (idempotency):** Lines 96-98 ✓  
**Matches Design:** Yes

---

### 2-4. `pass_chemical_notes`
**Design:** Yes, staff-only (§3-2)  
**Implementation:** Lines 101-133 ✓  
**RLS (Client Never Sees):** Line 129 comment + policies lines 125-128 ✓  
**Matches Design:** Yes  
**Critical:** `color_label` is CLIENT-FACING subset; formulation fields (`formula`, `oxidant_pct`, etc.) are STAFF-ONLY. Implementation correctly isolates via RLS.

---

### 2-5. `pass_link_tokens`
**Design:** Yes, required (§3-2)  
**Implementation:** Lines 136-143 ✓  
**Matches Design:** Yes

---

### 2-6. `pass_migrations`
**Design:** Yes, for paper card OCR (§3-2)  
**Implementation:** Lines 146-161 ✓  
**RLS:** Line 160-161 ✓  
**Matches Design:** Yes

---

## 3. Views

### 3-1. `pass_balances`
**Design:** Yes, for API readiness (§3-3)  
**Implementation:** Lines 167-184 ✓  
**Logic Check:**
- Sums `pass_point_events.delta` per customer ✓
- Computes expiry: `last_visit + (expiry_months||' months')::interval` ✓
- Detects pending bonus: `has_pending_bonus` flag ✓

**Match:** Yes, with revision.  
**Revision:** Removed `next_reward_threshold` and `max_reward_points` columns.  
**Reason:** These values depend on current balance, which is balance-dependent logic. Cannot be expressed as aggregated constants in SQL without subqueries per row.  
**New Approach:** `pass-get` Edge Function computes next reward as: "smallest `points_required` > current balance" (next goal) and "largest `points_required` <= current balance" (redeemable now).  
**View Scope:** Now returns only: `salon_id`, `customer_id`, `balance`, `last_visit`, `expires_on`, `has_pending_bonus`.

---

## 4. Seed Data (Commented Out)

**Design Spec (§3-2):** キレイ鶴見店のデフォルト値を投入  
**Implementation:** Lines 201-214, all commented out ✓  
**Reason:** Correct (requires salon UUID identification before prod apply)

**Recommendation:** Before applying migration:
1. Query: `select id from salons where name ilike '%鶴見%' and name ilike '%キレイ%';`
2. Verify exactly 1 result
3. Uncomment seed INSERTs and populate UUID
4. Verify benefits (25P/50P) don't already exist

---

## 5. Overall Risk Assessment

| Component | Risk | Notes |
|---|---|---|
| **ALTER TABLE** | 🟢 Low | All new columns; no collisions |
| **RLS Policies** | 🟢 Low | Standard tenant isolation pattern |
| **Uniqueness** | 🟢 Low | Constraints prevent double-accrual |
| **Foreign Keys** | 🟡 Medium | Assumes `customers`, `hpb_reservations`, `staff`, `salons` exist; migration should verify |
| **View Logic** | 🟢 Low | Reward computation moved to `pass-get` Edge Function (balance-dependent logic) |
| **Seed Data** | 🟢 Low | Commented; safe to review before apply |

---

## 6. Pre-Apply Verification Checklist

- [ ] Confirm existing tables: `customers`, `hpb_reservations`, `staff`, `salons`, `line_customer_links`
- [ ] Verify `consult_memos` schema (expects `line_user_id`, `concerns[]`, `memo_text`—check)
- [ ] Fix view `pass_balances`: change `sum(points_required)` → `min(points_required)` on line 181
- [ ] Identify キレイ鶴見店 salon ID
- [ ] Populate seed data with actual UUID
- [ ] Run against dev database first; verify no FK violations
- [ ] Test views: `select * from pass_balances limit 1;`
- [ ] Verify RLS doesn't block expected queries

---

## 7. Applied Revisions (2026-09-29)

### Revision 1: pass_balances View Simplification
**Original:** Included `next_reward_threshold` and `max_reward_points` computed via `sum(points_required)` with `order by`.  
**Problem:** `sum() order by` on non-aggregated columns violates SQL standard. Logic also balance-dependent (cannot be static in view).  
**Fix:** Removed both computed columns from view.  
**New Columns in View:** `salon_id`, `customer_id`, `balance`, `last_visit`, `expires_on`, `has_pending_bonus` (6 total)  
**Computation Moved To:** `pass-get` Edge Function (balance-aware reward calculation)  
**Impact:** View now purely aggregates ledger; reward logic shifts to application layer.

---

## 8. Blockers for Pass-Accrue Implementation

**Dependency:** §6 "同期botの拡張" must complete FIRST.  
Design specifies: `paid_amount`, `checkout_status`, `menu_lines` must be synced by bot.  
**Current State:** Bot not yet updated to fetch these from SALON BOARD.  
**Action:** Do NOT implement `pass-accrue` until bot verification in §6 is done.

---

## Conclusion
**Status:** ✓ Schema and functions already applied to production DB  
**This File:** Record-only. Do not apply `20260929_add_pass_system.sql` to production.  
**Next Phase:** Bot verification (§6) → `pass-accrue` Edge Function wrapper → UI implementation (awaiting Claude Design)
