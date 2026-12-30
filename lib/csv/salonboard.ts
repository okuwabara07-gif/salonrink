/** サロンボードから書き出したCSVの読み取り（ブラウザ内で動く。通信はしない） */
export type CsvKind = 'reservations' | 'sales'
export type FieldDef = { key: string; label: string; required?: boolean; aliases: string[] }

export const FIELDS: Record<CsvKind, FieldDef[]> = {
  reservations: [
    { key: 'id', label: '予約番号', required: true, aliases: ['予約番号', '予約ID', '予約No', '予約NO'] },
    { key: 'date', label: '来店日', required: true, aliases: ['来店日', '来店日時', '予約日', '予約日時', '来店予定日', '日付'] },
    { key: 'time', label: '開始時間', aliases: ['開始時間', '来店時間', '開始時刻', '来店時刻', '予約時間', '時間'] },
    { key: 'end', label: '終了時間', aliases: ['終了時間', '終了時刻'] },
    { key: 'minutes', label: '所要時間', aliases: ['所要時間', '施術時間', '所要時間(分)'] },
    { key: 'name', label: 'お客様名', required: true, aliases: ['お客様名', '氏名(漢字)', '氏名', '顧客名', '予約者名', 'お名前', '名前'] },
    { key: 'phone', label: '電話番号', aliases: ['電話番号', '電話番号1', '予約者連絡先', '連絡先', 'TEL'] },
    { key: 'staff', label: 'スタッフ', aliases: ['スタッフ', 'スタッフ名', '担当者', '担当スタッフ', 'スタイリスト'] },
    { key: 'menu', label: 'メニュー', aliases: ['メニュー', 'メニュー名', '予約メニュー', 'クーポン・メニュー'] },
    { key: 'booked', label: '予約を受け付けた日', aliases: ['予約受付日時', '予約受付日', '受付日時', '受付日', '予約登録日時', '登録日時', '登録日'] },
    { key: 'status', label: 'ステータス', aliases: ['ステータス', '状態', '予約ステータス'] },
  ],
  sales: [
    { key: 'salesId', label: '会計番号', aliases: ['会計ID', '会計番号', '会計No', '会計NO', '伝票番号'] },
    { key: 'id', label: '予約番号', aliases: ['予約番号', '予約ID', '予約No', '予約NO'] },
    { key: 'date', label: '会計日・来店日', required: true, aliases: ['会計日', '会計日時', '来店日', '来店日時', '売上日', '計上日', '日付'] },
    { key: 'time', label: '会計時間', aliases: ['会計時間', '会計時刻'] },
    { key: 'name', label: 'お客様名', required: true, aliases: ['お客様名', '氏名(漢字)', '氏名', '顧客名', 'お名前', '名前'] },
    { key: 'phone', label: '電話番号', aliases: ['電話番号', '電話番号1', '連絡先', 'TEL'] },
    { key: 'total', label: '1会計の合計金額', aliases: ['会計金額', 'お会計金額', '合計金額', '会計合計', '来店処理金額'] },
    { key: 'amount', label: '1行ごとの金額', aliases: ['金額', '売上金額', '明細金額', '税込金額', '小計'] },
    { key: 'menu', label: 'メニュー・商品名', aliases: ['メニュー・店販・割引・サービス・オプション', 'メニュー', 'メニュー名', '商品名', '明細', '内容'] },
    { key: 'category', label: '区分（施術・店販）', aliases: ['区分', '売上区分', '種別'] },
  ],
}

export type ReservationRow = {
  row: number; id: string; start: string; end: string; name: string
  phone?: string; staff?: string; menu?: string; booked?: string; state: 'confirmed' | 'cancelled' | 'no_show'
}
export type SalesLine = { name: string; price: number; kind: 'service' | 'retail' | 'reward' }
export type SalesRow = {
  row: number; salesId?: string; id?: string; date: string; at?: string
  name: string; phone?: string; paid: number; lines: SalesLine[]
}
export type RowError = { row: number; reason: string }

export function decodeCsv(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('shift_jis').decode(buf)
  }
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"' && cell === '') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

const nk = (s: string | undefined) => (s ?? '').normalize('NFKC').trim()
const key = (s: string) => nk(s).replace(/\s/g, '').toLowerCase()

/** 見出しの行を探し、列を自動で割り当てる */
export function detect(rows: string[][], kind: CsvKind): { header: number; map: Record<string, number> } {
  let best = { header: 0, map: {} as Record<string, number> }
  for (let h = 0; h < Math.min(rows.length, 10); h++) {
    const heads = rows[h].map(key)
    const map: Record<string, number> = {}
    const used = new Set<number>()
    for (const f of FIELDS[kind]) {
      for (const a of f.aliases) {
        const i = heads.indexOf(key(a))
        if (i >= 0 && !used.has(i)) { map[f.key] = i; used.add(i); break }
      }
    }
    if (Object.keys(map).length > Object.keys(best.map).length) best = { header: h, map }
  }
  return best
}

const p2 = (n: number) => String(n).padStart(2, '0')

export function toDate(v: string | undefined): string | null {
  const s = nk(v)
  const m = s.match(/^(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/) ?? s.match(/^(\d{4})(\d{2})(\d{2})(?!\d)/)
  if (!m) return null
  const [y, mo, d] = [+m[1], +m[2], +m[3]]
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? `${y}-${p2(mo)}-${p2(d)}` : null
}

export function toTimes(v: string | undefined): string[] {
  const s = nk(v)
  const found = [...s.matchAll(/(\d{1,2})\s*[:時]\s*(\d{2})/g)].map((m) => [+m[1], +m[2]])
  if (!found.length) { const m = s.match(/^(\d{1,2})(\d{2})$/); if (m) found.push([+m[1], +m[2]]) }
  return found.filter(([h, m]) => h < 24 && m < 60).map(([h, m]) => `${p2(h)}:${p2(m)}`)
}

export function toMinutes(v: string | undefined): number | null {
  const s = nk(v)
  const m = s.match(/^(?:(\d{1,2})\s*時間)?\s*(?:(\d{1,3})\s*分?)?$/) 
  const c = s.match(/^(\d{1,2}):(\d{2})$/)
  const n = c ? +c[1] * 60 + +c[2] : m ? (+(m[1] ?? 0)) * 60 + +(m[2] ?? 0) : 0
  return n > 0 && n <= 720 ? n : null
}

export function toYen(v: string | undefined): number | null {
  const s = nk(v).replace(/[,¥\\円\s]/g, '').replace(/^[▲△−]/, '-')
  return /^-?\d{1,8}$/.test(s) ? parseInt(s, 10) : null
}

const cleanName = (v: string | undefined) => nk(v).replace(/\s*様$/, '').replace(/\s+/g, ' ').slice(0, 100)
const cleanPhone = (v: string | undefined) => {
  let d = nk(v).replace(/\D/g, '')
  // 表計算ソフトで開いて先頭の0が落ちた番号を戻す
  if (/^[1-9]\d{8,9}$/.test(d)) d = '0' + d
  return /^0\d{9,10}$/.test(d) ? d : undefined
}
const blank = (r: string[]) => r.every((c) => !c.trim())

export function buildReservations(rows: string[][], header: number, map: Record<string, number>) {
  const out = new Map<string, ReservationRow>()
  const errors: RowError[] = []
  let assumedEnd = 0
  rows.slice(header + 1).forEach((r, i) => {
    if (blank(r)) return
    const row = header + i + 2
    const g = (k: string) => (map[k] === undefined ? undefined : r[map[k]])
    const id = nk(g('id')), date = toDate(g('date')), name = cleanName(g('name'))
    if (!/^[A-Za-z0-9-]{4,40}$/.test(id)) return void errors.push({ row, reason: '予約番号が読めません' })
    if (!date) return void errors.push({ row, reason: '来店日が読めません' })
    if (!name) return void errors.push({ row, reason: 'お客様名が空です' })
    // 日付と時刻が同じ列に入っている場合にも対応
    const times = map.time !== undefined ? toTimes(g('time')) : toTimes(nk(g('date')).replace(/^\d{8}/, ''))
    if (!times[0]) return void errors.push({ row, reason: '開始時間が読めません' })
    const start = new Date(`${date}T${times[0]}:00+09:00`)
    const endT = toTimes(g('end'))[0] ?? times[1]
    let end = endT ? new Date(`${date}T${endT}:00+09:00`) : null
    if (!end || +end <= +start) {
      const min = toMinutes(g('minutes'))
      if (!min) assumedEnd++
      end = new Date(+start + (min ?? 60) * 60000)
    }
    const st = nk(g('status'))
    const bd = toDate(g('booked'))
    const booked = bd ? new Date(`${bd}T${toTimes(nk(g('booked')).replace(/^\d{8}/, ''))[0] ?? '12:00'}:00+09:00`).toISOString() : undefined
    const state = /無断|no.?show/i.test(st) ? 'no_show' : /キャンセル|取消/.test(st) ? 'cancelled' : 'confirmed'
    out.set(id, {
      row, id, start: start.toISOString(), end: end.toISOString(), name, state, booked,
      phone: cleanPhone(g('phone')), staff: nk(g('staff')).slice(0, 100) || undefined, menu: nk(g('menu')).slice(0, 255) || undefined,
    })
  })
  return { rows: [...out.values()], errors, assumedEnd }
}

export function buildSales(rows: string[][], header: number, map: Record<string, number>) {
  const groups = new Map<string, SalesRow & { total: number | null; bad?: string }>()
  const errors: RowError[] = []
  rows.slice(header + 1).forEach((r, i) => {
    if (blank(r)) return
    const row = header + i + 2
    const g = (k: string) => (map[k] === undefined ? undefined : r[map[k]])
    const date = toDate(g('date')), name = cleanName(g('name'))
    const salesId = nk(g('salesId')) || undefined, id = nk(g('id')) || undefined
    const phone = cleanPhone(g('phone'))
    const time = toTimes(g('time'))[0] ?? toTimes(nk(g('date')).replace(/^\d{8}/, ''))[0]
    const k = salesId ? `s:${salesId}` : id ? `r:${id}` : `n:${name.replace(/\s/g, '')}|${phone ?? ''}|${date}|${time ?? ''}`
    const seen = groups.get(k)
    const total = map.total === undefined ? null : toYen(g('total'))
    const amount = map.amount === undefined ? null : toYen(g('amount'))
    // 1つでも読めない行がある会計は、少ない金額で登録しないよう会計ごと外す
    let bad: string | undefined
    if (!date) bad = '会計日が読めません'
    else if (!name) bad = 'お客様名が空です'
    else if (map.total !== undefined ? total === null && !(seen && nk(g('total')) === '') : amount === null) bad = '金額が読めません'
    if (bad) {
      errors.push({ row, reason: bad })
      if (seen) seen.bad = bad
      else groups.set(k, { row, date: date ?? '', name, paid: 0, lines: [], total: null, bad })
      return
    }
    const item = nk(g('menu')).slice(0, 255)
    const lines: SalesLine[] = item && amount !== null
      ? [{ name: item, price: amount, kind: item.startsWith('【PASS交換】') ? 'reward' : /店販|物販|商品/.test(nk(g('category'))) ? 'retail' : 'service' }]
      : []
    if (!seen) {
      groups.set(k, {
        row, salesId, id, date: date!, at: time ? new Date(`${date}T${time}:00+09:00`).toISOString() : undefined,
        name, phone, paid: total ?? amount ?? 0, lines, total,
      })
      return
    }
    seen.lines.push(...lines)
    if (map.total === undefined) seen.paid += amount ?? 0
    else if (total !== null && total !== seen.total && !seen.bad) {
      seen.bad = '同じ会計の中で合計金額が違います'
      errors.push({ row, reason: seen.bad })
    }
  })
  const out: SalesRow[] = []
  for (const g of groups.values()) {
    if (g.bad) continue
    const s: SalesRow = { row: g.row, salesId: g.salesId, id: g.id, date: g.date, at: g.at, name: g.name, phone: g.phone, paid: g.paid, lines: g.lines }
    if (s.paid < 0) { errors.push({ row: s.row, reason: '返金などのマイナス会計は手で確認してください' }); continue }
    out.push(s)
  }
  return { rows: out, errors }
}
