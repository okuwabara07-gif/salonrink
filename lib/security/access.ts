import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

type Denied = { ok: false; response: NextResponse }

const deny = (status: number, error: string): Denied => ({ ok: false, response: NextResponse.json({ error }, { status }) })

/** ログイン中の本人。クライアントから送られてきたIDは使わない */
export async function requireUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return deny(401, 'Unauthorized')
  return { ok: true as const, user, supabase }
}

/** 運営者だけ。ADMIN_EMAILS が未設定なら誰も通さない */
export async function requireAdmin() {
  const auth = await requireUser()
  if (!auth.ok) return auth
  const admins = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  if (!auth.user.email || !admins.includes(auth.user.email.toLowerCase())) return deny(403, 'Forbidden')
  return auth
}

/** そのサロンのオーナーだけ */
export async function requireSalonOwner(salonId: unknown) {
  const auth = await requireUser()
  if (!auth.ok) return auth
  if (typeof salonId !== 'string' || !salonId) return deny(400, 'salon_id required')
  const { data } = await auth.supabase.from('salons').select('id').eq('id', salonId).eq('owner_user_id', auth.user.id).maybeSingle()
  if (!data) return deny(403, 'Forbidden')
  return auth
}

/** 合言葉の照合。未設定・短すぎる合言葉では通さない */
export function secretMatches(given: string | null | undefined, expected: string | null | undefined): boolean {
  const a = Buffer.from(given ?? '')
  const b = Buffer.from(expected ?? '')
  return b.length >= 16 && a.length === b.length && crypto.timingSafeEqual(a, b)
}
