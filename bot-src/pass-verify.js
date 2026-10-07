// 保存済みの HTML で PASS 項目の読み取りを確認する（ネットワークには一切出ない）
// 使い方: xvfb-run -a node pass-verify.js <予約詳細.html> [<予約詳細でない.html>]
// 出力は金額・件数・予約ID・定型値のみ。氏名・電話番号・顧客番号は出さない
const fs = require('fs')
const { chromium } = require('playwright')
const { collectPassRaw, normalizePass } = require('./dist/pass.js')

const maskId = (v) => (v ? `${String(v).slice(0, 5)}${'*'.repeat(Math.max(String(v).length - 5, 0))}` : null)
const present = (v) => (v === null || v === undefined ? 'null' : `set(len=${String(v).length})`)

async function readRaw(context, file, counters) {
  const page = await context.newPage()
  await page.route('**/*', (route) => {
    counters.blocked++
    return route.abort()
  })
  await page.setContent(fs.readFileSync(file, 'utf8'), { waitUntil: 'domcontentloaded', timeout: 30000 })
  const raw = await page.evaluate(collectPassRaw)
  const reserveId = await page.evaluate("(() => { const el = document.querySelector('p#reserveId'); return el ? (el.textContent || '').trim() : '' })()")
  await page.close()
  return { raw, reserveId }
}

function unitChecks() {
  const base = {
    hasStatusTh: true, hasTotalTh: true, statusText: '会計済み', salesId: 'XX000000000000',
    salesDateText: '2026年9月30日(水) 10:45', visitAmountText: '3,900 円', totalAmountText: '4,000 円',
    lines: [{ name: 'カット', amountText: '3,900 円' }, { name: '【PASS交換】トリートメント', amountText: '0 円' }],
    customerNo: '-', customerId: '', phoneText: '090-0000-0000',
  }
  const n = (over) => normalizePass({ ...base, ...over })
  const checks = [
    ['会計済み+salesId → checked_out', n({}).checkout_status === 'checked_out'],
    ['会計済みでも salesId 空 → checkout_status を持たない', !('checkout_status' in n({ salesId: '' }))],
    ['会計済み以外 → checkout_status を持たない', !('checkout_status' in n({ statusText: '受付待ち' }))],
    ['会計日時 → JST', n({}).checked_out_at === '2026-09-30T10:45:00+09:00'],
    ['会計日時なし → null', n({ salesDateText: '' }).checked_out_at === null],
    ['来店処理金額を優先', n({}).paid_amount === 3900],
    ['来店処理金額なし → 合計金額', n({ visitAmountText: '' }).paid_amount === 4000],
    ['金額が両方なし → paid_amount を持たない', !('paid_amount' in n({ visitAmountText: '', totalAmountText: '' }))],
    ['1000万以上 → paid_amount を持たない', !('paid_amount' in n({ visitAmountText: '10,000,000 円' }))],
    ['マイナス → paid_amount を持たない', !('paid_amount' in n({ visitAmountText: '-500 円' }))],
    ['【PASS交換】→ reward', n({}).menu_lines[1].kind === 'reward' && n({}).menu_lines[0].kind === 'service'],
    ['明細の金額', n({}).menu_lines[0].price === 3900 && n({}).menu_lines[1].price === 0],
    ['顧客番号「-」→ null', n({}).hpb_customer_no === null],
    ['顧客番号 空 → null', n({ customerNo: '' }).hpb_customer_no === null],
    ['顧客番号あり → 値', n({ customerNo: '0001234' }).hpb_customer_no === '0001234'],
    ['customerId 空 → null', n({}).sb_customer_id === null],
    ['電話は数字のみ', n({}).customer_phone === '09000000000'],
    ['電話 空 → null', n({ phoneText: '' }).customer_phone === null],
    ['ステータス th なし → null（書かない）', n({ hasStatusTh: false }) === null],
    ['合計金額 th なし → null（書かない）', n({ hasTotalTh: false }) === null],
  ]
  let ok = 0
  for (const [name, pass] of checks) {
    console.log(`  ${pass ? 'OK ' : 'NG '} ${name}`)
    if (pass) ok++
  }
  console.log(`[VERIFY] unit ${ok}/${checks.length}`)
  return ok === checks.length
}

;(async () => {
  const [detailFile, otherFile] = process.argv.slice(2)
  let ok = unitChecks()
  const counters = { blocked: 0 }
  const browser = await chromium.launch({ headless: false, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] })
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true })

    const { raw, reserveId } = await readRaw(context, detailFile, counters)
    const f = normalizePass(raw)
    console.log(`[VERIFY] detail reserveId=${maskId(reserveId)} layout=${f ? 'ok' : 'mismatch'}`)
    if (f) {
      console.log(`  sb_status=${f.sb_status}`)
      console.log(`  checkout_status=${'checkout_status' in f ? f.checkout_status : '(書かない)'}`)
      console.log(`  checked_out_at=${f.checked_out_at}`)
      console.log(`  paid_amount=${'paid_amount' in f ? f.paid_amount : '(書かない)'}`)
      console.log(`  menu_lines count=${f.menu_lines.length} ${JSON.stringify(f.menu_lines.map((l) => ({ nameLen: l.name.length, price: l.price, kind: l.kind })))}`)
      console.log(`  sales_id=${maskId(f.sales_id)}`)
      console.log(`  hpb_customer_no=${present(f.hpb_customer_no)}`)
      console.log(`  sb_customer_id=${present(f.sb_customer_id)}`)
      console.log(`  customer_phone=${f.customer_phone === null ? 'null' : `digits=${f.customer_phone.length}`}`)
      console.log(`  keys=${Object.keys(f).sort().join(',')}`)
    } else {
      ok = false
    }

    if (otherFile) {
      const other = await readRaw(context, otherFile, counters)
      const g = normalizePass(other.raw)
      console.log(`[VERIFY] non-detail page layout=${g ? 'ok（想定外）' : 'mismatch（想定どおり書かない）'}`)
      if (g) ok = false
    }
    console.log(`[VERIFY] blocked requests=${counters.blocked}（すべて中断、外部への通信なし）`)
  } finally {
    await browser.close()
  }
  console.log(`[VERIFY] result=${ok ? 'PASS' : 'FAIL'}`)
  process.exit(ok ? 0 : 1)
})().catch((e) => {
  console.error('[VERIFY] error:', e.message)
  process.exit(1)
})
