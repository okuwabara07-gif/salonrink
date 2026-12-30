import type { ReservationRow, SalesRow, RowError } from './salonboard'

export type Existing = {
  id: string; hpb_reservation_id: string; start_time: string; customer_name: string | null
  customer_phone: string | null; checkout_status: string | null; sales_id: string | null
}
const nm = (s: string | null | undefined) => (s ?? '').normalize('NFKC').replace(/\s/g, '')
const ph = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')
export const jstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10)

export function planReservations(rows: ReservationRow[], existing: Existing[]) {
  const byId = new Map(existing.map((e) => [e.hpb_reservation_id, e]))
  const slot = new Set(existing.map((e) => `${nm(e.customer_name)}|${Date.parse(e.start_time)}`))
  const insert: ReservationRow[] = [], update: ReservationRow[] = [], skipped: RowError[] = []
  let done = 0
  for (const r of rows) {
    const e = byId.get(r.id)
    if (e) {
      if (e.checkout_status === 'checked_out') done++
      else update.push(r)
    } else if (slot.has(`${nm(r.name)}|${Date.parse(r.start)}`)) skipped.push({ row: r.row, reason: '同じお客様・同じ時刻の予約が別の番号で登録済みです' })
    else insert.push(r)
  }
  return { insert, update, skipped, done }
}

/** 会計を予約に結びつける。候補が1件に決まらないものは登録しない */
export function planSales(rows: SalesRow[], existing: Existing[]) {
  const matched: { target: Existing; sale: SalesRow }[] = [], skipped: RowError[] = []
  const used = new Set<string>()
  let done = 0
  const known = new Set(existing.map((e) => e.sales_id).filter(Boolean))
  for (const s of rows) {
    if (s.salesId && known.has(s.salesId)) { done++; continue }
    let c = s.id ? existing.filter((e) => e.hpb_reservation_id === s.id) : []
    if (!c.length) {
      const day = existing.filter((e) => jstDate(e.start_time) === s.date && !['cancelled', 'no_show'].includes(e.checkout_status ?? ''))
      if (s.phone) c = day.filter((e) => ph(e.customer_phone) === s.phone)
      // 電話番号が両方にあって食い違うものは、同姓同名の別人として扱う
      if (!c.length) c = day.filter((e) => nm(e.customer_name) === nm(s.name) && !(s.phone && ph(e.customer_phone)))
    }
    if (!c.length) { skipped.push({ row: s.row, reason: '合う予約がありません（先に予約一覧を取り込んでください）' }); continue }
    if (c.length > 1) { skipped.push({ row: s.row, reason: '同じ日に予約が複数あり、どれか決められません' }); continue }
    if (c[0].checkout_status === 'checked_out') { done++; continue }
    if (used.has(c[0].id)) { skipped.push({ row: s.row, reason: '1つの予約に会計が複数あります' }); continue }
    used.add(c[0].id)
    matched.push({ target: c[0], sale: s })
  }
  return { matched, skipped, done }
}
