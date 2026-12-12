# SalonRink PASS システム設計書 v1.2

作成日：2026-09-29　対象：キレイ鶴見店（先行導入）→ 全SalonRinkサロン（無料提供）

---

## 0. 確定事項（本日時点）

| 項目 | 決定 |
|---|---|
| 位置づけ | 既存カルテの上に載せる「サロン単位でONにできる機能」。キレイ固有値はコードに書かずDB設定値にする |
| 料金 | PASS本体は全サロン0円。原価のかかる「HPB自動連携」「通知」だけ有料側 |
| 購入ポイント | 会計金額（税込）÷1,000円、端数切り捨て |
| 次回予約ボーナス | 来店当日中に次回予約を入れた客に、**次回来店の会計時に** +2P（予約キャンセル時は無効） |
| 紙スタンプ移行 | 紙スタンプ1個＝1P |
| 有効期限 | 最終来店日から12ヶ月 |
| 特典 | 25P＝スタンダードトリートメント、50P＝髪質改善トリートメント（交換式・差し引き） |
| 付与方式 | SALON BOARDの会計済み・金額を同期botが取得して自動付与。**スタッフの手入力を前提にする設計は不可** |
| 物販 | 購入ポイントの対象に含める（物販のみ会員割引にする案は検討中 §11） |
| 交換方式 | SALON BOARDに0円の「ポイント交換」メニューを登録し、会計で選ぶと自動で差し引き |
| 店側画面 | デスクトップの当日一覧を常時表示（自動更新） |
| 客側画面 | LIFFホーム最上部に会員証。薬剤の配合は客側に出さない |

---

## 1. 全体構成

```mermaid
flowchart TD
  SB[SALON BOARD] --> BOT[同期bot ConoHa VPS]
  BOT --> RES[(hpb_reservations 拡張)]
  RES --> ACC[pass-accrue]
  ACC --> PT[(pass_point_events)]
  ACC --> CHEM[(pass_chemical_notes)]
  LIFF[LIFF 会員証] --> LINK[pass-link]
  LINK --> CL[(line_customer_links)]
  LIFF --> GET[pass-get]
  LIFF --> MEMO[pass-memo]
  MEMO --> CM[(consult_memos)]
  PT --> GET
  TODAY[店側 当日一覧] --> TD[pass-today]
  RES --> TD
  CHEM --> TD
  CM --> TD
  CRON[pg_cron] --> NTF[pass-notify]
  NTF --> OA[サロンのLINE公式]
```

---

## 2. 既存資産の再利用（本番DB実測 2026-09-29）

新規テーブルを増やす前に、既にあるものを使う。

| 既存テーブル | 現状 | PASSでの使い方 |
|---|---|---|
| `salons` | 1行 | サロン本体。変更なし |
| `customers` | 2行。`visit_count`・`last_visit`・`line_user_id`あり | 客マスタとして使う。SALON BOARD顧客番号を追加 |
| `line_customer_links` | 0行。line_user_id × salon_id × customer_id | LINE会員とサロン客の紐付けにそのまま使う |
| `hpb_reservations` | 1,952行。**status は全件 confirmed、raw_dataは staff_id / duration のみ** | 会計・金額・顧客番号の列を追加（§6 最重要） |
| `staff` | 0行。auth紐付け列なし | `auth_user_id` を追加して店側ログインに使う |
| `consult_memos` | 0行。line_user_id・concerns[]・memo_text | 来店前メモに流用。salon_id・reservation_id を追加 |
| `line_accounts` | 1行。サロンごとのチャネルトークン | 客向け通知はサロン自身のLINE公式から送る（配信費はサロン負担） |
| `visit_followups` | 0行 | 施術後フォロー。現行のまま併存 |
| `karte_recipes` | 0行 | 今回は使わない（薬剤は `pass_chemical_notes` に集約。将来統合を検討） |

---

## 3. テーブル設計

### 3-1. 既存テーブルへの追加列

```sql
-- customers
alter table customers
  add column hpb_customer_no text,          -- SALON BOARD顧客番号
  add column first_visit_at timestamptz;
create unique index on customers (salon_id, hpb_customer_no)
  where hpb_customer_no is not null;

-- hpb_reservations
alter table hpb_reservations
  add column customer_id uuid references customers(id),
  add column hpb_customer_no text,
  add column checkout_status text default 'reserved'
    check (checkout_status in ('reserved','checked_out','cancelled','no_show')),
  add column paid_amount integer,            -- 税込会計額（円）
  add column checked_out_at timestamptz,
  add column menu_lines jsonb,               -- [{name, price, kind: service|retail|reward}] 会計明細
  add column booked_at timestamptz,          -- 予約受付日時（次回予約ボーナス判定用）
  add column pending_bonus boolean default false; -- 次回予約ボーナス対象の予約

-- staff
alter table staff add column auth_user_id uuid unique;

-- consult_memos
alter table consult_memos
  add column salon_id uuid references salons(id),
  add column reservation_id uuid references hpb_reservations(id),
  add column choice text;  -- same / brighter / gray_concern / photo
```

### 3-2. 新規テーブル

```sql
-- サロンごとのポイント規定（キレイ固有値はここに入れる）
create table pass_programs (
  salon_id          uuid primary key references salons(id),
  enabled           boolean not null default false,
  yen_per_point     integer not null default 1000,
  next_booking_bonus integer not null default 2,      -- 次回予約ボーナス
  expiry_months     integer not null default 12,      -- 最終来店日から
  include_retail    boolean not null default true,
  retail_discount_pct integer,                        -- 物販会員割引（検討中・null=なし）
  auto_accrue       boolean not null default false,   -- HPB連携ありのみtrue
  paper_stamp_rate  numeric not null default 1,       -- 紙スタンプ1個=1P
  updated_at        timestamptz default now()
);

-- 特典
create table pass_rewards (
  id               uuid primary key default gen_random_uuid(),
  salon_id         uuid not null references salons(id),
  name             text not null,
  points_required  integer not null,
  hpb_menu_keyword text not null,   -- 例: 'ポイント交換：スタンダードTR'
  active           boolean default true,
  sort_order       integer default 0
);

-- ポイント台帳（追記のみ。残高はここから集計）
create table pass_point_events (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null references salons(id),
  customer_id    uuid not null references customers(id),
  delta          integer not null,
  reason         text not null check (reason in
                   ('purchase','next_booking_bonus','redeem','migration','adjust','expire')),
  reservation_id uuid references hpb_reservations(id),  -- 付与対象の来店
  source_reservation_id uuid references hpb_reservations(id), -- ボーナスの発生元（前回来店）
  reward_id      uuid references pass_rewards(id),
  amount_yen     integer,
  note           text,
  created_by     text not null default 'system',
  created_at     timestamptz default now()
);
create unique index pass_point_events_once
  on pass_point_events (reservation_id, reason)
  where reservation_id is not null;          -- 二重付与防止

-- 薬剤メモ（店側専用。客側APIからは一切返さない）
create table pass_chemical_notes (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null references salons(id),
  customer_id    uuid not null references customers(id),
  reservation_id uuid references hpb_reservations(id),
  visited_on     date not null,
  service_type   text,          -- retouch / full / highlight など
  formula        jsonb,         -- [{maker, product, shade, ratio, grams}]
  oxidant_pct    numeric,
  process_min    integer,
  heat           boolean,
  root_growth_cm numeric,
  gray_ratio     integer,
  scalp_note     text,
  finish         text,          -- ◎ ○ △
  handover       text,          -- 次回への申し送り
  patch_test_on  date,
  color_label    text,          -- 客側に出す色名だけ（例: ダークブラウン）
  source         text not null check (source in ('carry_over','edited','migration')),
  updated_by     uuid,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);
create unique index on pass_chemical_notes (reservation_id) where reservation_id is not null;

-- 紐付け済み登録QR（未登録客にその場で表示）
create table pass_link_tokens (
  token       text primary key,     -- ランダム32文字
  salon_id    uuid not null references salons(id),
  customer_id uuid not null references customers(id),
  expires_at  timestamptz not null, -- 発行から30分
  used_at     timestamptz,
  used_by     text                  -- line_user_id
);

-- 紙カード移行（撮影→AI読み取り→確認）
create table pass_migrations (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references salons(id),
  image_path   text not null,       -- Storage: pass-migrations/
  extracted    jsonb,               -- 氏名/スタンプ数/薬剤履歴
  confidence   numeric,
  customer_id  uuid references customers(id),
  status       text default 'pending'
    check (status in ('pending','needs_review','approved','rejected')),
  reviewed_at  timestamptz
);
```

### 3-3. 残高ビュー

```sql
create view pass_balances as
select c.salon_id, c.id as customer_id,
  coalesce(sum(e.delta),0)                          as balance,
  c.last_visit,
  (c.last_visit + (p.expiry_months||' months')::interval)::date as expires_on,
  exists (select 1 from hpb_reservations r
          where r.customer_id = c.id and r.pending_bonus
            and r.checkout_status = 'reserved')                    as has_pending_bonus
from customers c
join pass_programs p on p.salon_id = c.salon_id and p.enabled
left join pass_point_events e on e.customer_id = c.id
group by c.salon_id, c.id, c.last_visit, p.expiry_months;
```

---

## 4. 権限（RLS）

| 主体 | 方式 | 見える範囲 |
|---|---|---|
| 客 | LIFFのIDトークンをEdge Functionで検証 → service roleで取得（既存 get-mycarte と同じ型） | 自分の残高・履歴・前回の色名・写真。**薬剤メモは返さない** |
| スタッフ | Supabase Auth → `staff.auth_user_id` → salon_id | 自店の全データ |
| bot / cron | service role | 全件 |

新規テーブルはすべて RLS 有効。スタッフ用ポリシーは `salon_id in (select salon_id from staff where auth_user_id = auth.uid())` の1本で統一する。

---

## 5. Edge Functions

| 関数 | 呼び出し元 | 役割 |
|---|---|---|
| `pass-get` | 客LIFF | 残高、次の特典まで、ボーナス期限、履歴20件、前回の色名と写真、来店前メモの状態 |
| `pass-link` | 客LIFF | ①トークンQR → 即紐付け ②手入力（氏名＋電話下4桁）→ 一致1件なら紐付け、それ以外は店側で確定 |
| `pass-memo` | 客LIFF | 来店前メモ（同じ／明るく／白髪が気になる／写真）を consult_memos に保存 |
| `pass-accrue` | 同期bot完了後に呼ぶ | 会計済みの新規予約を処理（下記ロジック）。冪等 |
| `pass-today` | 店側画面 | 当日予約＋来店回数＋前回日＋前回薬剤＋今回の希望＋登録状況 |
| `pass-chem-update` | 店側画面 | 薬剤メモの修正（source を edited に） |
| `pass-link-issue` | 店側画面 | 未登録客の登録QRトークンを発行 |
| `pass-migrate` | 店側画面 | 紙カード画像をAI読み取り（本番モデル `claude-haiku-4-5-20251001` 固定）→ pass_migrations |
| `pass-notify` | pg_cron（毎日10:00） | 予約前日の来店前メモ依頼、次回予約がない客への予約案内（前回来店から5週後） |

### pass-accrue のロジック

1. `checkout_status='checked_out'` かつ未処理の予約を取得
2. `hpb_customer_no` で customers を特定（無ければ作成）
3. 交換判定：`menu_lines` に `pass_rewards.hpb_menu_keyword` を含む → `redeem`（-必要P）。残高不足なら付与せず店側にアラート
4. 購入：`floor(交換メニューを除く施術＋物販の合計 ÷ yen_per_point)` → `purchase`
5. 次回予約ボーナス（2段階）
   - **発生**：今回の来店日（0:00〜23:59）に `booked_at` がある同一客の未来の予約を探し、あれば `pending_bonus=true` を立てる（ポイントはまだ付かない）
   - **付与**：`pending_bonus=true` の予約が会計済みになった時点で `next_booking_bonus`（+2P）
   - **無効**：その予約がキャンセルされたら `pending_bonus` を外す。日時変更は予約IDが変わっても同一客・同一受付なら引き継ぐ
6. 薬剤：前回の pass_chemical_notes を複製して今回分を `carry_over` で作成
7. customers の `last_visit`・`visit_count` を更新
8. すべて1トランザクション。unique制約により再実行しても二重にならない

### 例外処理

| ケース | 処理 |
|---|---|
| 同日に会計が2件 | 購入Pは両方付与、ボーナスは1回まで |
| 会計取消・返金 | 同予約の付与分を打ち消す `adjust` を追加（削除しない） |
| 期限切れ | 日次cronで残高分を `expire` として差し引く |
| LINE未登録の客 | ポイントは customers に貯まる。登録した時点で表示される |

---

## 6. 同期botの拡張（最重要・ブロッカー）

**現状の同期データには、会計済み・金額・顧客番号が含まれていない**（全件 status=confirmed、raw_data は staff_id / duration のみ）。自動付与はこの3項目が前提。

| 取得項目 | 取得元（SALON BOARD） | 優先 |
|---|---|---|
| 顧客番号 | 予約詳細 | 必須 |
| 会計済み／取消 | 会計・売上一覧 | 必須 |
| 会計額（税込）と明細 | 会計詳細 | 必須 |
| 明細の区分（施術／物販／交換） | 会計詳細 | 必須 |
| 予約受付日時 | 予約詳細 | 必須（次回予約ボーナス） |
| 来店履歴（過去分） | 顧客詳細 | 初回のみ一括 |

**方針：金額はSALON BOARDからの同期のみ。スタッフの手入力による補完は行わない。**
取得できない項目がある間は、その項目に依存する付与を保留し、店側画面に「同期待ち」と表示する。

実行間隔：営業日 9:00 と以降15分ごと（現行の headful Playwright + xvfb を維持。ヘッドレス化しない）。

**検証手順（実装順#2の最初に行う）**：
1. SALON BOARDの会計（売上）一覧と会計詳細のDOMを、既存botのセッションで保存する
2. 金額・明細・会計済みフラグ・顧客番号・予約受付日時の5項目の位置を特定する
3. 前日分で同期し、SALON BOARDの日計と合計金額が一致することを確認する

---

## 7. 画面

### 客側（LIFF、既存 `app/liff/` 配下）

| パス | 内容 |
|---|---|
| `/liff/home`（既存に追加） | 最上部に会員証カード：残高、次の特典まであと◯P、「次回予約済み：来店時に+2P」または「次回予約で+2P」、前回の施術（日付・色名・写真）、来店前メモボタン |
| `/liff/pass` | ポイント履歴、特典一覧（25P／50P）、有効期限 |
| `/liff/pass/link` | 初回紐付け（トークン or 氏名＋電話下4桁） |
| `/liff/pass/memo` | 来店前メモ（4択＋写真） |

PASS未導入サロンの客・一般ユーザーには会員証カードを出さない（既存ホームのまま）。

### 店側（デスクトップ、`app/salon/` 新設）

| パス | 内容 |
|---|---|
| `/salon/today` | 当日一覧。列：時刻／客名・回数・新規／メニュー／前回日（経過）／前回薬剤／今回の希望／登録状況／次回予約ボーナス対象。前回から8週超は黄色。30秒ごとに自動更新 |
| `/salon/today/[reservationId]` | 詳細：薬剤直近3回、写真、申し送り、登録QR |
| `/salon/pass/migrate` | 紙カードの一括撮影と、要確認行だけのレビュー |
| `/salon/pass/settings` | ポイント規定・特典の編集 |
| `/salon/pass/stats` | 登録率、交換数、次回予約率 |

認証は `layout.tsx`（server component）で行う。middleware は使わない。端末は初回ログイン後セッション保持。

※ app ディレクトリの位置（`app/` か `src/app/`）は実装前にリポジトリで確認する。LIFFは `app/liff/` 実績あり。

---

## 8. 通知と費用

- 客向け通知は `line_accounts` の**サロン自身のLINE公式**から送る → 配信費はサロン負担（SalonRinkの原価ゼロ）
- 追加メッセージは2026-10-01から1通3円
- 送信条件：①予約前日の来店前メモ依頼（「明日のご来店で+2Pが付きます」を併記）②次回予約がない客へ、前回来店から5週後に「次回予約で+2P」の案内
- 1客あたり月2通まで上限

---

## 9. 実装順と完了条件

| # | 作業 | 完了条件 |
|---|---|---|
| 1 | マイグレーション（§3）と pass_programs / pass_rewards にキレイの値を投入 | テーブル作成、RLS有効、キレイ行が1件 |
| 2 | 同期bot拡張（§6） | 前日分の予約に顧客番号・会計済み・金額が入る |
| 3 | `pass-accrue` | 過去7日分を流して二重付与0、残高が手計算と一致 |
| 4 | `/salon/today` と `pass-today` | デスクトップで当日一覧が自動更新で表示される |
| 5 | LIFF会員証（`pass-get` / `pass-link`） | 実機で残高とボーナス期限が表示される |
| 6 | 来店前メモ（`pass-memo`）と当日一覧への表示 | メモが店側の「今回の希望」列に出る |
| 7 | 紙カード移行（`pass-migrate`） | 10枚で試験し、要確認率と誤読率を記録 |
| 8 | 通知（`pass-notify`） | 期限7日前と前日の2種が1回ずつ届く |

---

## 10. 未決事項

1. SALON BOARDの会計画面から5項目が取得できるか（§6の検証）
2. 物販の扱い（§11）
3. 交換メニュー名の決定（§12）

---

## 11. 物販の扱い（検討中）

| 案 | 内容 | サロンの実質負担 | 効果 |
|---|---|---|---|
| A. 物販もポイント対象（現行） | 1,000円=1P | 低い（特典は施術で返すため原価は材料費と時間） | 再来店の動機になる |
| B. 物販はポイント対象外＋会員割引 | 会員は物販◯%OFF | 高い（現金値引きがそのまま粗利を削る） | その場の購入を促す |
| C. A＋限定特典（推奨） | 物販もポイント対象。加えて会員限定の「リピート購入割」やLIFFストアでの会員価格 | 中（対象商品を絞れる） | 再来店と物販の両方 |

LIFFストア（既存）での購入もPASSポイントの対象にすると、店頭以外の物販売上もPASSに集約できる。

## 12. 交換メニュー名（SALON BOARD登録用）

条件：botが誤検知しない固有の接頭辞、スタッフが一目でわかる、HPBの掲載メニューには出さない（店内専用・0円）。

| 案 | 例 |
|---|---|
| ①接頭辞型（推奨） | 【PASS交換】スタンダードTR 25P ／ 【PASS交換】髪質改善TR 50P |
| ②記号型 | ★P25 スタンダードトリートメント ／ ★P50 髪質改善トリートメント |
| ③会員特典型 | 会員特典｜スタンダードTR（25P） ／ 会員特典｜髪質改善TR（50P） |

botは `pass_rewards.hpb_menu_keyword` と明細名の前方一致で判定する。

---

## 13. LINE予約（C案を本命、A案をフォールバック）

### 方針
- **HPBは新規集客ツールとして残す。** LINE予約はリピーターの予約手段を増やすもので、HPBを置き換えるものではない
- HPBで予約したいリピーターはそのままHPBで予約できる（誘導はするが強制しない）
- **本命（C）**：LINE内で空き枠を選んで即予約。botがSALON BOARDに店舗予約として書き込む。HPB手数料がかからない
- **フォールバック（A）**：C案の稼働前、およびC案で書き込みに失敗したときは、HPBの予約ページへの直リンクを表示する
- どちらもスタッフの操作はゼロ

### 構成
| 要素 | 内容 |
|---|---|
| 空き枠の同期 | botがSALON BOARDのスケジュール（スタッフ×時間枠）を15分ごとに取得 → `sb_availability` |
| 予約の受付 | LIFF `/liff/reserve`：メニュー選択（前回と同じメニューを先頭）→ 空き枠 → 確定 |
| 書き込み | 受付と同時に `line_bookings` に `pending_write` で登録 → botが1分以内にSALON BOARDへ書き込み → 再読込で確認 → `confirmed` |
| 客への通知 | 受付直後「予約を受け付けました（確定までお待ちください）」→ 確定後に確認メッセージ |
| 失敗時 | 枠が埋まっていた・書き込み失敗 → 客に別の枠を案内し、HPB予約ページのリンクも出す。オーナーにアラート |
| 変更・キャンセル | 初期は「お電話またはHPBで」。2段階目でLINEからのキャンセルもbotで反映 |

### テーブル（追加）
```sql
create table sb_availability (
  salon_id   uuid not null references salons(id),
  staff_name text not null,
  slot_start timestamptz not null,
  slot_end   timestamptz not null,
  synced_at  timestamptz not null default now(),
  primary key (salon_id, staff_name, slot_start)
);

create table line_bookings (
  id             uuid primary key default gen_random_uuid(),
  salon_id       uuid not null references salons(id),
  customer_id    uuid references customers(id),
  line_user_id   text not null,
  menu_id        uuid references salon_menus(id),
  start_at       timestamptz not null,
  staff_name     text,
  status         text not null default 'pending_write'
    check (status in ('pending_write','confirmed','failed','cancelled')),
  sb_reservation_id text,           -- 書き込み後のSALON BOARD予約ID
  fail_reason    text,
  booked_at      timestamptz default now(),
  confirmed_at   timestamptz
);
```
既存の `reservations`（2行）・`salon_menus`（10行）・`salon_settings`（営業時間・枠）は、実装前に列を確認して流用できるものは流用する。

### PASSとの連動
- LINE予約は `booked_at` を自前で持つため、次回予約ボーナスの判定が確実になる
- 会員証に「◯/◯ ご予約済み」を即時表示できる

### リスクと対策
| リスク | 対策 |
|---|---|
| SALON BOARDへの自動書き込みの可否・利用規約 | 着手前に規約を確認。書き込み頻度を抑え、単一ワーカーで順次処理 |
| 二重予約（同期間隔の間に他経路で埋まる） | 書き込み直前に空き枠を再取得して確認。埋まっていれば失敗扱いで別枠を案内 |
| ログイン情報の変更で停止 | 既存の同期停止アラートを流用（過去に7日停止の事故あり） |
| 書き込みの失敗に気づかない | `pending_write` が5分を超えたらオーナーにアラート |
| リピーターがLINEに移り、HPBの口コミ・予約実績が減って新規集客が弱まる | HPBでの予約も選べる形を維持。HPB経由の月間予約数と口コミ数を導入効果（S5）で監視し、減少が見えたら誘導を弱める |

### 実装順（PASSの後）
| # | 作業 | 完了条件 |
|---|---|---|
| 9 | 会員証とリッチメニューに「予約する」（A：HPB直リンク） | タップでHPB予約ページが開く |
| 10 | 空き枠の同期（読み取りのみ） | SALON BOARDの空き枠と一致 |
| 11 | LIFF予約画面と `line_bookings` | テスト予約が `pending_write` で入る |
| 12 | botの書き込みと確認 | テスト予約がSALON BOARDに反映され `confirmed` になる |
| 13 | 本番切替（Aのリンクを出すのは失敗時のみに） | 1週間の失敗率を記録
