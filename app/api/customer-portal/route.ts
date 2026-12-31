import { getStripe } from '@/lib/stripe'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/** ログイン中の本人の契約だけを開く（送られてきた userId は使わない） */
export async function POST() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 })

    const { data } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!data?.stripe_customer_id) {
      return NextResponse.json({ error: 'ご契約が見つかりません' }, { status: 404 })
    }

    const session = await getStripe().billingPortal.sessions.create({
      customer: data.stripe_customer_id,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL ?? 'https://salonrink.com'}/dashboard/more/plan`,
    })
    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Customer Portal Error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
