// PASS: 予約詳細の画面から会計情報を読む（読み取りのみ。クリック処理は置かない）
// セレクタは docs/pass/bot-probe-report.md で確認したものだけを使う

export interface PassRaw {
  hasStatusTh: boolean
  hasTotalTh: boolean
  statusText: string
  salesId: string
  salesDateText: string
  visitAmountText: string
  totalAmountText: string
  lines: { name: string; amountText: string }[]
  customerNo: string
  customerId: string
  phoneText: string
}

export interface PassMenuLine {
  name: string
  price: number | null
  kind: 'reward' | 'service'
}

export interface PassFields {
  sb_status: string | null
  checkout_status?: 'checked_out'
  checked_out_at: string | null
  paid_amount?: number
  menu_lines: PassMenuLine[]
  sales_id: string | null
  hpb_customer_no: string | null
  sb_customer_id: string | null
  customer_phone: string | null
}

const REWARD_PREFIX = '【PASS交換】'
const PAID_AMOUNT_MAX = 10_000_000

// page.evaluate に渡してブラウザ側で実行する。外側の変数・関数を参照しないこと
export function collectPassRaw(): PassRaw {
  const doc: any = (globalThis as any).document
  const text = (el: any): string => (el ? el.textContent || '' : '').replace(/\s+/g, ' ').trim()
  const value = (selector: string): string => {
    const el = doc.querySelector(selector)
    return el && typeof el.value === 'string' ? el.value.trim() : ''
  }
  const ths: any[] = Array.from(doc.querySelectorAll('th'))
  const findTh = (label: string): any => ths.find((th) => text(th) === label) || null
  const nextTd = (th: any): any => {
    const el = th ? th.nextElementSibling : null
    return el && el.tagName === 'TD' ? el : null
  }
  // th の後ろに並ぶ td（次の th まで）のうち、数字を含む最初のもの
  const amountAfter = (th: any): string => {
    let el = th ? th.nextElementSibling : null
    while (el && el.tagName === 'TD') {
      const t = text(el)
      if (/\d/.test(t)) return t
      el = el.nextElementSibling
    }
    return ''
  }

  const statusTh = findTh('ステータス')
  const totalTh = findTh('合計金額')
  const statusTd = nextTd(statusTh)

  const lines = Array.from(doc.querySelectorAll('tr.reserveSales')).map((row: any) => {
    const tds = row.querySelectorAll('td')
    return { name: text(tds[1]), amountText: text(row.querySelector('td.cellAmountRs')) }
  })

  return {
    hasStatusTh: !!statusTh,
    hasTotalTh: !!totalTh,
    statusText: statusTd ? text(statusTd.querySelector('p')) : '',
    salesId: value('input#salesId'),
    salesDateText: text(doc.querySelector('p#salesDate')),
    visitAmountText: amountAfter(findTh('来店処理金額')),
    totalAmountText: amountAfter(totalTh),
    lines,
    customerNo: value('input#customerNo'),
    customerId: value('input[name="customerId"]'),
    phoneText: text(nextTd(findTh('電話番号'))),
  }
}

function toYen(s: string): number | null {
  const digits = s.replace(/[^\d]/g, '')
  if (!digits) return null
  const n = parseInt(digits, 10)
  return /^\s*[-−－▲△]/.test(s) ? -n : n
}

// 「2026年9月30日(水) 10:45」を JST の時刻として読む
function parseJstDateTime(s: string): string | null {
  const m = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})日.*?(\d{1,2}):(\d{2})/)
  if (!m) return null
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00+09:00`
  return Number.isNaN(new Date(iso).getTime()) ? null : iso
}

// 画面の形が想定と違うときは null（呼び出し側は PASS の列を一切書かない）
export function normalizePass(raw: PassRaw): PassFields | null {
  if (!raw.hasStatusTh || !raw.hasTotalTh) return null

  const salesId = raw.salesId || null
  const customerNo = raw.customerNo.trim()
  const phone = raw.phoneText.replace(/[^\d]/g, '')

  const fields: PassFields = {
    sb_status: raw.statusText || null,
    checked_out_at: parseJstDateTime(raw.salesDateText),
    menu_lines: raw.lines
      .filter((l) => l.name)
      .map((l) => ({
        name: l.name,
        price: toYen(l.amountText),
        kind: l.name.startsWith(REWARD_PREFIX) ? 'reward' : 'service',
      })),
    sales_id: salesId,
    hpb_customer_no: customerNo === '' || customerNo === '-' || customerNo === '－' ? null : customerNo,
    sb_customer_id: raw.customerId || null,
    customer_phone: phone || null,
  }

  // 会計済みのときだけ書く。それ以外は列ごと送らず、既存の値を残す
  if (raw.statusText === '会計済み' && salesId) fields.checkout_status = 'checked_out'

  const paid = toYen(raw.visitAmountText) ?? toYen(raw.totalAmountText)
  if (paid !== null && paid >= 0 && paid < PAID_AMOUNT_MAX) fields.paid_amount = paid

  return fields
}
