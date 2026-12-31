import { getStripe } from '@/lib/stripe'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/security/access'

function getSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST() {
  try {

    // 送られてきたIDではなく、ログイン中の本人の契約だけを開く
    const access = await requireUser()
    if (!access.ok) return access.response

    const supabase = getSupabaseClient()

    // ユーザーのStripe Customer IDを取得
    const { data: user, error } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', access.user.id)
      .single()

    if (error || !user?.stripe_customer_id) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
    }

    // Stripe Customer Portalセッションを作成
    const stripe = getStripe()
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripe_customer_id,
      return_url: `${process.env.NEXT_PUBLIC_SALONRINK_URL}/dashboard`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Customer Portal Error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
