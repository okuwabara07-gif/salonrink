import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { jstDate, planReservations, planSales, type Existing } from '@/lib/csv/match'
import type { ReservationRow, SalesRow } from '@/lib/csv/salonboard'

export const maxDuration = 60

const MAX = 1500
const DAY = 86400e3
const str = (v: unknown, n: number) => (typeof v === 'string' && v.length <= n ? v : undefined)
const iso = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined)
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

function reservation(r: Record<string, unknown>): ReservationRow | null {
  const id = str(r.id, 40), start = iso(r.start), end = iso(r.end), name = str(r.name, 100)
  if (!id || !/^[A-Za-z0-9-]{4,40}$/.test(id) || !start || !end || Date.parse(end) <= Date.parse(start) || !name) return null
  const state = r.state === 'cancelled' || r.state === 'no_show' ? r.state : 'confirmed'
  return { row: Number(r.row) || 0, id, start, end, name, state, phone: str(r.phone, 11), staff: str(r.staff, 100), menu: str(r.menu, 255), booked: iso(r.booked) }
}

function sale(r: Record<string, unknown>): SalesRow | null {
  const date = str(r.date, 10), name = str(r.name, 100), paid = r.paid
  if (!date || !/^\d{4}-\d\d-\d\d$/.test(date) || !name || typeof paid !== 'number' || !Number.isInteger(paid) || paid < 0 || paid >= 1e7) return null
  if (!Array.isArray(r.lines) || r.lines.length > 60) return null
  const lines: SalesRow['lines'] = []
  for (const l of r.lines as Record<string, unknown>[]) {
    const n = str(l?.name, 255)
    if (!n || typeof l.price !== 'number' || !Number.isInteger(l.price)) return null
    lines.push({ name: n, price: l.price, kind: l.kind === 'retail' || l.kind === 'reward' ? l.kind : 'service' })
  }
  return { row: Number(r.row) || 0, date, name, paid, lines, salesId: str(r.salesId, 60), id: str(r.id, 40), phone: str(r.phone, 11), at: iso(r.at) }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('ログインし直してください', 401)
  // 取り込み先は、ログイン中のオーナー本人のサロンだけ
  const { data: salons } = await supabase.from('salons').select('id').eq('owner_user_id', user.id).limit(1)
  const salonId = salons?.[0]?.id as string | undefined
  if (!salonId) return fail('サロンが見つかりません', 404)

  let body: { kind?: unknown; rows?: unknown; commit?: unknown }
  try { body = await req.json() } catch { return fail('データを読めませんでした') }
  if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > MAX) return fail(`1回に取り込めるのは${MAX}件までです`)
  const kind = body.kind === 'sales' ? 'sales' : 'reservations'
  const parsed = (body.rows as Record<string, unknown>[]).map((r) => (r ? (kind === 'sales' ? sale(r) : reservation(r)) : null))
  if (parsed.some((r) => !r)) return fail('形の合わない行があります')

  const db = createAdminClient()
  const times = kind === 'sales'
    ? (parsed as SalesRow[]).map((r) => Date.parse(`${r.date}T00:00:00+09:00`))
    : (parsed as ReservationRow[]).map((r) => Date.parse(r.start))
  const lo = times.reduce((a, b) => Math.min(a, b)), hi = times.reduce((a, b) => Math.max(a, b))
  if (hi - lo > 400 * DAY) return fail('期間は1年分までにしてください')

  const cols = 'id,hpb_reservation_id,start_time,customer_name,customer_phone,checkout_status,sales_id'
  const existing: Existing[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('hpb_reservations').select(cols).eq('salon_id', salonId).neq('source', 'test')
      .gte('start_time', new Date(lo - DAY).toISOString()).lte('start_time', new Date(hi + 2 * DAY).toISOString())
      .order('id').range(from, from + 999)
    if (error) return fail('登録済みの予約を確認できませんでした', 500)
    existing.push(...(data as Existing[]))
    if (data.length < 1000) break
  }
  const now = new Date().toISOString()

  if (kind === 'reservations') {
    const rows = parsed as ReservationRow[]
    // 日時変更で期間の外にある予約も、番号で見つける
    const known = new Set(existing.map((e) => e.hpb_reservation_id))
    const rest = rows.map((r) => r.id).filter((id) => !known.has(id))
    for (let i = 0; i < rest.length; i += 200) {
      const { data, error } = await db.from('hpb_reservations').select(cols).eq('salon_id', salonId).in('hpb_reservation_id', rest.slice(i, i + 200))
      if (error) return fail('登録済みの予約を確認できませんでした', 500)
      existing.push(...(data as Existing[]))
    }
    const plan = planReservations(rows, existing)
    const result = { insert: plan.insert.length, update: plan.update.length, done: plan.done, skipped: plan.skipped }
    if (body.commit !== true) return NextResponse.json(result)

    const groups = new Map<string, Record<string, unknown>[]>()
    const add = (r: ReservationRow, isNew: boolean) => {
      const row: Record<string, unknown> = {
        salon_id: salonId, hpb_reservation_id: r.id, start_time: r.start, end_time: r.end, customer_name: r.name,
        status: r.state === 'confirmed' ? 'confirmed' : 'cancelled', checkout_status: r.state === 'confirmed' ? 'reserved' : r.state, updated_at: now,
      }
      if (r.phone) row.customer_phone = r.phone
      if (r.staff) row.staff_name = r.staff
      if (r.menu) row.menu_name = r.menu
      if (r.booked) row.booked_at = r.booked
      // synced_at は自動読み取りの停止を見張る項目なので、CSVでは入れない
      if (isNew) Object.assign(row, { source: 'hpb', synced_at: null, raw_data: { source: 'csv', imported_at: now } })
      const k = Object.keys(row).sort().join()
      groups.set(k, [...(groups.get(k) ?? []), row])
    }
    plan.insert.forEach((r) => add(r, true))
    plan.update.forEach((r) => add(r, false))
    for (const g of groups.values()) {
      const { error } = await db.from('hpb_reservations').upsert(g, { onConflict: 'salon_id,hpb_reservation_id' })
      if (error) return fail('保存の途中で止まりました。同じファイルをもう一度取り込めば続きから入ります', 500)
    }
    const { error } = await db.rpc('pass_after_sync', { p_salon_id: salonId })
    return NextResponse.json({ ...result, saved: true, after: error ? 'お客様の紐付けだけ失敗しました' : null })
  }

  const plan = planSales(parsed as SalesRow[], existing)
  const { data: program } = await db.from('pass_programs').select('enabled,auto_accrue,points_enabled,accrue_from,yen_per_point').eq('salon_id', salonId).maybeSingle()
  const points = program?.enabled && program.auto_accrue && program.points_enabled
    ? plan.matched.reduce((n, m) => {
        const at = m.sale.at ?? m.target.start_time
        return program.accrue_from && Date.parse(at) < Date.parse(program.accrue_from) ? n : n + Math.floor(m.sale.paid / program.yen_per_point)
      }, 0)
    : null
  const result = {
    matched: plan.matched.length, amount: plan.matched.reduce((n, m) => n + m.sale.paid, 0),
    done: plan.done, skipped: plan.skipped, points, days: new Set(plan.matched.map((m) => jstDate(m.target.start_time))).size,
  }
  if (body.commit !== true) return NextResponse.json(result)

  let saved = 0
  for (let i = 0; i < plan.matched.length; i += 20) {
    const res = await Promise.all(plan.matched.slice(i, i + 20).map(({ target, sale: s }) =>
      db.from('hpb_reservations').update({
        checkout_status: 'checked_out', status: 'confirmed', paid_amount: s.paid, checked_out_at: s.at ?? target.start_time,
        sb_status: '会計済み', updated_at: now, ...(s.lines.length ? { menu_lines: s.lines } : {}),
        ...(s.salesId ? { sales_id: s.salesId } : {}), ...(s.phone && !target.customer_phone ? { customer_phone: s.phone } : {}),
      }).eq('id', target.id).eq('salon_id', salonId).neq('checkout_status', 'checked_out').select('id')))
    if (res.some((r) => r.error)) return fail('保存の途中で止まりました。同じファイルをもう一度取り込めば続きから入ります', 500)
    saved += res.reduce((n, r) => n + (r.data?.length ?? 0), 0)
  }
  const { error } = await db.rpc('pass_after_sync', { p_salon_id: salonId })
  return NextResponse.json({ ...result, saved: true, savedCount: saved, after: error ? '会計は保存しましたが、ポイントの計算に失敗しました' : null })
}
