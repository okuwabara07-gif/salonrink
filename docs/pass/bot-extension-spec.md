# 同期bot拡張 実装仕様 v1（PASS 自動付与）

目的：既存の同期botが開いている「予約詳細」から会計情報を読み取って保存し、同期の最後にDB関数を呼んでポイントを自動付与する。
追加アクセス：0（予約詳細は既に全件開いている）。SALON BOARD 上の操作は読み取りのみ。

前提：docs/pass/bot-probe-report.md（検証結果）を正とする。推測でセレクタを書かない。

---

## 0. 作業前に確認して報告すること
1. botのソースの場所（ローカルのディレクトリ）と、VPS の /root/salonrink-sync-bot/dist へどうやって配置しているか（build → scp? git pull? 手動?）。分からなければ止まる
2. ローカルのソースをビルドした dist と、VPS 上の dist の sha256 が一致するか（一致しなければ、VPS 側の方が新しい可能性があるので止まる）
3. 既存の upsert（hpb_reservations への書き込み）の onConflict と、更新している列の一覧

## 1. 予約詳細から追加で読む項目（既に開いている画面）

| 保存先（hpb_reservations） | 取得元 | 規則 |
|---|---|---|
| sb_status | `th`「ステータス」の隣の `td > p` の文言 | 文言をそのまま（例：会計済み） |
| checkout_status | 上の文言 | 「会計済み」かつ `input#salesId` に値あり → `'checked_out'`。それ以外は **書かない**（既存値を維持。`reserved` へ戻さない） |
| checked_out_at | `p#salesDate` | 「2026年9月30日(水) 10:45」→ JST として timestamptz に変換 |
| paid_amount | `th`「来店処理金額」の隣の `td`。無ければ「合計金額」 | 数字以外を除いて整数（円） |
| menu_lines | `tr.reserveSales` の各行 | `[{name, price, kind}]`。name＝メニュー・店販列の文言、price＝`td.cellAmountRs` の数字、kind＝name が `【PASS交換】` で始まれば `'reward'`、それ以外は `'service'` |
| sales_id | `input#salesId` | 値（空なら null） |
| hpb_customer_no | `input#customerNo` | 値が空・「-」なら null |
| sb_customer_id | `input[name=customerId]`（hidden、id なし） | 値（空なら null） |
| customer_phone | 予約詳細の電話番号欄 | 数字のみ（空なら null） |

検査（必ず入れる）：
- 「ステータス」「合計金額」の `th` が見つからない画面は、上記の項目を**一切書かず**、`[PASS] layout mismatch reserveId=<ID>` を1行ログに出して次へ進む（他の既存項目の同期は従来どおり）
- `paid_amount` が 0 未満または 10,000,000 以上なら書かない

## 2. 書いてはいけない列
`customer_id` `booked_at` `pending_bonus` `bonus_source_id` `pass_processed_at`（DB関数が管理する）。
upsert の更新列に含めないこと。

## 3. 同期完了後の呼び出し
同期が成功して「✓ Sync status updated」を出した直後に、Supabase RPC を1回呼ぶ：
```
POST {SUPABASE_URL}/rest/v1/rpc/pass_after_sync
headers: apikey / Authorization: Bearer {SUPABASE_SERVICE_KEY}（既存と同じ鍵）
body: { "p_salon_id": "<そのサロンの salon_id>" }
```
返り値 `{resolved, processed, flagged, skipped}` を件数だけログに出す。失敗しても同期自体は失敗扱いにしない（警告ログのみ）。

## 4. ログの規則
- 氏名・電話番号・顧客番号・鍵は出さない。件数・予約ID・金額のみ
- `dist/supabase.js` 16〜18行目の `[Supabase Init]`（鍵の長さ・先頭文字・文字コード）の出力を削除する

## 5. 触ってはいけないもの
予約詳細の「会計情報を修正する」「予約変更」「領収書」、売上明細の「CSV出力」「印刷」。クリック処理を一切追加しない。

## 6. 配置と切り戻し
1. ローカルでビルド → テスト（ユニットテストがあれば実行。無ければ、保存済み snapshots の予約詳細 HTML を読み込ませてパース結果を確認するスクリプトを1本作る。VPS の HTML は VPS 上で読む）
2. 同期完了直後の窓（毎時04分・34分）で：
   - `cp -r /root/salonrink-sync-bot/dist /root/salonrink-sync-bot/dist.bak-$(date +%Y%m%d%H%M)`
   - 新しい dist を配置（0 で確認した方法と同じ手段）
   - `pm2 restart salonrink-sync --update-env`
3. 次の同期を待ち、ログで「✓ Sync status updated」と `[PASS]` の件数が出ることを確認
4. 失敗したら即切り戻し：`rm -rf dist && mv dist.bak-… dist && pm2 restart salonrink-sync --update-env`
5. 2回連続で同期が成功したら完了報告

## 7. 完了報告に含めるもの
- 変更ファイルの一覧（bot のソース）
- 1回目の同期ログの `[PASS]` 行（件数のみ）
- `layout mismatch` の件数
- 切り戻しを行ったかどうか

想定外のエラーは調べずに止まって報告。コンテキスト70%で状態を docs/pass/bot-impl-state.md に保存して止まる。
