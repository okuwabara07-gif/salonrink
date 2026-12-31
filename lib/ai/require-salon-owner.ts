import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/** ログイン中の人がそのサロンのオーナーか。違えば返すべきエラーを返す */
export async function requireSalonOwner(salonId: unknown): Promise<NextResponse | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data } = await supabase
    .from('salons')
    .select('id')
    .eq('id', String(salonId))
    .eq('owner_user_id', user.id)
    .maybeSingle()
  return data ? null : NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}
