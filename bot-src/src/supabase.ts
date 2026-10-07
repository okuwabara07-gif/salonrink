import { createClient } from '@supabase/supabase-js'
import type { PassFields } from './pass'

const SUPABASE_URL = process.env.SUPABASE_URL?.trim()
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY?.trim()

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY environment variables are required')
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
})

export interface SalonCredentials {
  salon_id: string
  hpb_salon_id: string
  hpb_login_id_enc: string
  hpb_password_enc: string
}

export interface Reservation {
  hpb_reservation_id: string
  customer_name: string
  menu_name: string
  start_time: string
  end_time: string
  status: string
  raw_data: Record<string, unknown>
  pass?: PassFields
}

export async function getAllSalonCredentials(): Promise<SalonCredentials[]> {
  const { data, error } = await supabase
    .from('salon_hpb_credentials')
    .select('salon_id, hpb_salon_id, hpb_login_id_enc, hpb_password_enc')

  if (error) {
    throw new Error(`Failed to fetch salon credentials: ${error.message}`)
  }

  return data || []
}

export async function upsertReservations(salonId: string, reservations: Reservation[]): Promise<void> {
  if (reservations.length === 0) {
    console.log(`No reservations to upsert for salon ${salonId}`)
    return
  }

  const syncedAt = new Date().toISOString()
  const baseRecord = (r: Reservation) => ({
    salon_id: salonId,
    hpb_reservation_id: r.hpb_reservation_id,
    customer_name: r.customer_name,
    menu_name: r.menu_name,
    start_time: r.start_time,
    end_time: r.end_time,
    status: r.status,
    raw_data: r.raw_data,
    synced_at: syncedAt,
  })

  // 行によって送る列が違う（PASS の列なし／checkout_status なし 等）。
  // 1回の upsert に混ぜると欠けた列が null で上書きされるので、列の組ごとに分けて送る
  const groups = new Map<string, { rows: Reservation[]; records: Record<string, unknown>[] }>()
  for (const r of reservations) {
    const record: Record<string, unknown> = { ...baseRecord(r), ...(r.pass ?? {}) }
    const key = Object.keys(record).sort().join(',')
    const group = groups.get(key) ?? { rows: [], records: [] }
    group.rows.push(r)
    group.records.push(record)
    groups.set(key, group)
  }

  for (const group of groups.values()) {
    const { error } = await supabase
      .from('hpb_reservations')
      .upsert(group.records, { onConflict: 'hpb_reservation_id' })
    if (!error) continue

    const hasPassColumns = group.rows.some(r => r.pass)
    if (!hasPassColumns) {
      throw new Error(`Failed to upsert reservations: ${error.message}`)
    }

    // PASS の列が原因で失敗しても、従来の列の同期は止めない
    console.warn(`[PASS] upsert with pass columns failed rows=${group.rows.length} code=${error.code}: ${error.message}`)
    const { error: baseError } = await supabase
      .from('hpb_reservations')
      .upsert(group.rows.map(baseRecord), { onConflict: 'hpb_reservation_id' })
    if (baseError) {
      throw new Error(`Failed to upsert reservations: ${baseError.message}`)
    }
  }

  console.log(`Upserted ${reservations.length} reservations for salon ${salonId}`)
}

// 同期成功の直後に1回呼ぶ。失敗しても同期は失敗扱いにしない
export async function runPassAfterSync(salonId: string): Promise<void> {
  try {
    const { data, error } = await supabase.rpc('pass_after_sync', { p_salon_id: salonId })
    if (error) {
      console.warn(`[PASS] after_sync failed code=${error.code}: ${error.message}`)
      return
    }
    const result = (Array.isArray(data) ? data[0] : data) ?? {}
    const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0) || 0)
    console.log(`[PASS] after_sync resolved=${n(result.resolved)} processed=${n(result.processed)} flagged=${n(result.flagged)} skipped=${n(result.skipped)}`)
  } catch (err) {
    console.warn(`[PASS] after_sync failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

export async function getSyncStatus(salonId: string): Promise<any> {
  const { data, error } = await supabase
    .from('sync_status')
    .select('*')
    .eq('salon_id', salonId)
    .maybeSingle()

  if (error && error.code !== 'PGRST116') {
    throw new Error(`Failed to get sync status: ${error.message}`)
  }

  return data
}

export async function updateSyncStatus(
  salonId: string,
  status: 'healthy' | 'unhealthy' | 'maintenance',
  error?: string
): Promise<void> {
  const updates: Record<string, any> = {
    salon_id: salonId,
    status,
    updated_at: new Date().toISOString(),
  }

  if (status === 'healthy') {
    updates.last_sync_at = new Date().toISOString()
    updates.last_error = null
    updates.consecutive_failures = 0
  } else {
    updates.last_error = error || null
  }

  const { error: upsertError } = await supabase
    .from('sync_status')
    .upsert(updates, { onConflict: 'salon_id' })

  if (upsertError) {
    throw new Error(`Failed to update sync status: ${upsertError.message}`)
  }

  console.log(`Updated sync status for salon ${salonId} to ${status}`)
}

export async function incrementFailureCount(salonId: string): Promise<{ consecutive_failures: number }> {
  // Get current count
  const current = await getSyncStatus(salonId)
  const newCount = (current?.consecutive_failures || 0) + 1

  const { error } = await supabase
    .from('sync_status')
    .upsert({
      salon_id: salonId,
      consecutive_failures: newCount,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'salon_id' })

  if (error) {
    throw new Error(`Failed to increment failure count: ${error.message}`)
  }

  return { consecutive_failures: newCount }
}

export async function resetFailureCount(salonId: string): Promise<void> {
  const { error } = await supabase
    .from('sync_status')
    .update({
      consecutive_failures: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('salon_id', salonId)

  if (error) {
    throw new Error(`Failed to reset failure count: ${error.message}`)
  }
}
