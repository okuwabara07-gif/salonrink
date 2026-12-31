import { getStripe } from '@/lib/stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import { applyCheckout, applySubscriptionChange } from '@/lib/billing/salon-subscription'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const signature = req.headers.get('stripe-signature')
  if (!signature) {
    return Response.json({ error: 'Missing signature' }, { status: 400 })
  }

  const body = await req.text()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret) {
    console.error('STRIPE_WEBHOOK_SECRET is not set')
    return Response.json(
      { error: 'Server configuration error' },
      { status: 500 }
    )
  }

  const stripe = getStripe()
  const supabase = createAdminClient()

  let event
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret)
  } catch (error) {
    console.error('Webhook signature verification failed:', error)
    return Response.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as any

        // ===== 物販(都度決済 mode=payment)の処理 =====
        if (session.mode === 'payment') {
          const orderId = session.metadata?.order_id || session.client_reference_id
          if (!orderId) {
            console.warn('[webhook] payment session without order_id')
            break
          }
          // 注文を paid に更新(既に paid ならスキップ=冪等性)
          const { data: ord } = await supabase
            .from('orders')
            .select('id, items, payment_status')
            .eq('id', orderId)
            .maybeSingle()
          if (!ord || ord.payment_status === 'paid') {
            break
          }
          // Stripe API 2026-03-25.dahlia 以降は配送先が collected_information.shipping_details に移動(旧 shipping_details はフォールバック)
          const ship = session.collected_information?.shipping_details || session.shipping_details || null
          const addr = ship?.address || null
          await supabase
            .from('orders')
            .update({
              payment_status: 'paid',
              stripe_payment_intent: session.payment_intent || null,
              shipping_name: ship?.name || session.customer_details?.name || null,
              shipping_postal: addr?.postal_code || null,
              shipping_address: [
                addr?.state,
                addr?.city,
                addr?.line1,
                addr?.line2,
              ].filter(Boolean).join(' ') || null,
              shipping_phone: session.customer_details?.phone || null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', orderId)
          // 在庫減算
          const items = Array.isArray(ord.items) ? ord.items : []
          for (const it of items) {
            if (!it.product_id) continue
            const { data: prod } = await supabase
              .from('products')
              .select('stock')
              .eq('id', it.product_id)
              .maybeSingle()
            if (prod) {
              const next = Math.max(0, (prod.stock || 0) - (it.qty || 1))
              await supabase.from('products').update({ stock: next }).eq('id', it.product_id)
            }
          }
          break
        }
        // ===== ここから既存のサブスク処理 =====
        // お客様向けの課金（metadata.plan なし）は Supabase 側の stripe-webhook が担当
        if (!session.subscription || !session.metadata?.plan) break
        const subscription = (await stripe.subscriptions.retrieve(session.subscription as string)) as any
        await applyCheckout(supabase, session, subscription)
        break
      }

      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        // 知らせは順番が前後して届くことがあるので、必ず最新の状態を取り直す
        const subscription = (await stripe.subscriptions.retrieve((event.data.object as any).id)) as any
        await applySubscriptionChange(supabase, subscription)
        break
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as any
        console.error('Payment failed for invoice:', invoice.id, {
          customerId: invoice.customer,
          amount: invoice.amount_due,
          reason: invoice.status_transitions?.finalized_at,
        })
        break
      }
    }

    return Response.json({ received: true })
  } catch (error) {
    console.error('Webhook processing error:', error)
    return Response.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    )
  }
}
