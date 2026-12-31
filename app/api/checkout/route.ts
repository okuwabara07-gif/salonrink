import { createClient } from '@/lib/supabase/server'
import { getStripe } from '@/lib/stripe'
import { isUsable, PAID_PLAN } from '@/lib/billing/salon-subscription'
import { NextResponse } from 'next/server'

/**
 * 「まるごと」月980円の申し込み。
 * STRIPE_PRICE_ID_MARUGOTO を設定するまでは受け付けない（旧プランの価格では決済しない）。
 */
export async function POST() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'ログインが必要です' }, { status: 401 })

    const price = process.env.STRIPE_PRICE_ID_MARUGOTO
    if (!price || !process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json({ error: '「まるごと」は準備中です。受付開始まで料金はかかりません。' }, { status: 503 })
    }

    const { data: salon } = await supabase.from('salons').select('id').eq('owner_user_id', user.id).limit(1).maybeSingle()
    if (!salon) return NextResponse.json({ error: '先にサロンを登録してください' }, { status: 409 })

    const { data: current, error } = await supabase
      .from('subscriptions')
      .select('status')
      .eq('user_id', user.id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    // 二重の契約を防ぐ
    if (isUsable(current?.status)) return NextResponse.json({ error: 'すでにご契約中です' }, { status: 409 })

    const origin = process.env.NEXT_PUBLIC_APP_URL ?? 'https://salonrink.com'
    const metadata = { plan: PAID_PLAN, plan_scope: 'salon_plan' }
    const session = await getStripe().checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata },
      metadata,
      client_reference_id: user.id,
      customer_email: user.email,
      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/more/plan`,
    })
    if (!session.url) throw new Error('no checkout url')
    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Checkout error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '申し込み画面を開けませんでした' }, { status: 500 })
  }
}
