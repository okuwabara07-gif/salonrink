# 指示書 v2：SALON BOARD 会計データ取得の検証（設計書 §6）

目的：PASSの自動ポイント付与に必要な5項目が、SALON BOARDから取得できるかを検証する。
今回は「調査と報告」だけ。既存botの改修・本番DBへの書き込みはしない。

## 取得したい5項目
1. 顧客番号
2. 会計済み／取消のフラグ
3. 会計額（税込）
4. 明細の区分（施術／店販）と各金額
5. 予約受付日時（予約がSALON BOARDに登録された日時）

参考（読み取りのみ）：スケジュール画面の空き枠（スタッフ×時間）

---

## 絶対禁止（違反しそうになったら止まって報告）
- 稼働中botの停止・再起動・設定変更（pm2 stop/restart/delete/reload、systemctl の stop/restart）
- /root/salonrink-sync-bot 配下のファイルの編集・削除・git操作
- **.env の中身を表示するコマンドすべて**（cat / grep / head / tail / less / sed -n / awk での表示、pm2 env、printenv、env、echo $VAR）。キー名だけ必要なときは次の1行のみ可：
  `grep "=" /root/salonrink-sync-bot/.env | sed "s/=.*//"`
- 復号したログイン情報・トークン・鍵を、ログ・画面・ファイル・報告に出すこと
- SALON BOARD上で状態が変わる操作（会計確定、予約登録・変更・取消、顧客情報の編集）。許可はログイン・画面遷移・検索・日付切替のみ
- ヘッドレス実行（必ず headful + xvfb）
- Supabaseへの書き込み、リポジトリへの push
- **想定外のエラーが出たとき、原因を調べて別の方法を試すこと。** エラーが出たら、その時点で止まって、エラー内容と直前の操作を報告する

## 前提情報（確認済み）
- bot: /root/salonrink-sync-bot、pm2名 salonrink-sync、起動 `xvfb-run -a node -r dotenv/config dist/server.js`
- 同期は毎時00分・30分、所要約4分
- ログイン情報は .env ではなく **Supabaseの salon_hpb_credentials に暗号化保存**。復号は dist/crypto.js（鍵は .env の ENCRYPTION_KEY）
- メモリ 960MB、swap 2GB。OOMの履歴なし
- SSHは `ssh conoha-bot`（設定済み）

---

## 手順

### 工程0：コンテキストの管理
- 進捗は docs/pass/bot-probe-state.md に随時追記する
- コンテキストが **70%** を超えたら、進捗を追記して止まる（次のセッションで再開）

### 工程1：状態確認（読み取りのみ）
```
ssh conoha-bot "pm2 ls; free -m | head -2; tail -5 /root/.pm2/logs/salonrink-sync-out*.log"
```
関門1：online、available ≥ 400MB、直近ログに連続エラーなし。満たさなければ止まる。
（ログの氏名・電話は報告時にマスク）

### 工程2：調査用スクリプトの作成
- 場所：VPSの ~/sb-probe/probe.js（既存botのディレクトリには作らない）
- ログイン情報の取得方法：**既存botのモジュールを require して流用する**（自前で実装しない）
  ```js
  // 例
  const { getAllSalonCredentials } = require('/root/salonrink-sync-bot/dist/supabase.js');
  const { decrypt } = require('/root/salonrink-sync-bot/dist/crypto.js');
  ```
  実際の関数名・引数は dist/ を読んで合わせる（読むのは可、編集は不可）
- 実行方法（環境変数は dotenv で読み込み、表示はしない）：
  ```
  cd /root/salonrink-sync-bot && NODE_PATH=/root/salonrink-sync-bot/node_modules \
  DOTENV_CONFIG_PATH=/root/salonrink-sync-bot/.env \
  xvfb-run -a node -r dotenv/config ~/sb-probe/probe.js
  ```
- probe.js のログ出力は `[PROBE]` の固定文言と、URL・セレクタ名・件数のみ。変数の値を出力しない
- ブラウザは1タブ、画像読み込み無効、処理が終わったら必ず close する
- 実行前に、probe.js の中で console.log / console.error / writeFile に渡している内容を1つずつ確認し、秘密値が含まれないことを報告してから実行

### 工程3：実行タイミング（関門2）
- 直近の同期の完了をログで確認してから開始し、次の同期の10分前までに終える
  （例：14:04〜14:20、14:34〜14:50）
- 過ぎたら途中でもブラウザを閉じて中断し、次の窓に回す
- 実行中は別のsshで `free -m` を10秒ごとに確認し、available が150MBを切ったら即中断

### 工程4：画面の保存
対象（前日分）：
- 会計（売上）一覧
- 会計詳細 2〜3件（施術のみ／店販あり）
- 予約詳細 2〜3件（同じ客のもの）
- 顧客詳細 1件
- スケジュール画面 1日分

保存：各画面のHTMLとスクリーンショットを ~/sb-probe/snapshots/ に保存（chmod 600、VPS外に出さない、7日後に削除）

### 工程5：関門3
調査後、次の同期が正常に完了したことをログで確認。セッション切れ・同期失敗があれば、以降を中止して報告。

### 工程6：5項目の特定
各項目について：
- 画面（URLのパターン）とセレクタ
- セレクタの安定性（id・固定クラスか、位置依存か）
- 一覧のページ送りの有無
- 予約と会計の紐付け方法（予約IDで結べるか、顧客番号＋日付で結ぶしかないか）
- 前日の会計額の合計が、SALON BOARDの日計と一致するか

---

## 報告フォーマット
A. 結論：5項目それぞれ「取得可／条件付き／不可」
B. 項目別：| 項目 | 画面（URLパターン） | セレクタ | サンプル値（マスク済み） | 安定性 | 備考 |
   マスク：氏名は姓の1文字目のみ、電話は下4桁以外＊、顧客番号は末尾3桁以外＊
C. 予約と会計の紐付け方法
D. 日計との照合結果
E. 既存botへの追加作業の見積もり（開く画面数、1回の同期の所要時間の増分）
F. リスク（同時ログイン、画面構造の変更、アクセス頻度）
G. vault記録用テキスト（Supabaseに書けなければテキストで出す）

取得できない項目があっても、代替手段は実装しない。スタッフの手入力で補う方式は不可。報告で止まる。
