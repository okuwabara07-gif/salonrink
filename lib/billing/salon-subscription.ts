import type { SupabaseClient } from '@supabase/supabase-js'

/** 「まるごと」月980円。salons.plan / subscriptions.plan には medium で保存する（lib/plans.ts） */
export const PAID_PLAN = 'medium'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KNOWN_PLANS = ['basic', 'small', 'medium', 'free']

/** 使える状態の契約。past_due は Stripe の再請求が終わるまで止めない */
const USABLE = ['active', 'trialing', 'past_due']
export const isUsable = (status: string | null | undefined) => !!status && USABLE.includes(status)

type StripeSub = {
  id: string
  customer: string | { id: string }
  status: string
  trial_end?: number | null
  cancel_at_period_end?: boolean
  current_period_end?: number
  items?: { data?: { current_period_end?: number }[] }
}

const iso = (sec?: number | null) => (sec ? new Date(sec * 1000).toISOString() : null)
const idOf = (v: string | { id: string }) => (typeof v === 'string' ? v : v.id)

function check(error: { message: string } | null, step: string) {
  // 失敗を返すと Stripe が時間をおいて送り直す。黙って進めると「払ったのに使えない」になる
  if (error) throw new Error(`${step}: ${error.message}`)
}

function fields(sub: StripeSub) {
  return {
    stripe_customer_id: idOf(sub.customer),
    stripe_subscription_id: sub.id,
    status: sub.status,
    trial_ends_at: iso(sub.trial_end),
    current_period_end: iso(sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end),
    cancel_at_period_end: !!sub.cancel_at_period_end,
  }
}

async function setSalonPlan(db: SupabaseClient, userId: string, plan: string) {
  const { error } = await db.from('salons').update({ plan }).eq('owner_user_id', userId)
  check(error, 'salons.plan')
}

/** 申し込み完了。サロンの契約でないもの（お客様向けの課金など）は何もせず false */
export async function applyCheckout(
  db: SupabaseClient,
  session: { client_reference_id?: string | null; metadata?: Record<string, string> | null },
  sub: StripeSub
): Promise<boolean> {
  const userId = session.client_reference_id ?? ''
  const plan = session.metadata?.plan ?? ''
  if (!UUID.test(userId) || !KNOWN_PLANS.includes(plan)) return false
  const { error } = await db
    .from('subscriptions')
    .upsert({ user_id: userId, plan, ...fields(sub) }, { onConflict: 'user_id' })
  check(error, 'subscriptions.upsert')
  await setSalonPlan(db, userId, isUsable(sub.status) ? plan : 'free')
  return true
}

/** 契約の変化（更新・支払い失敗・解約）。いまの契約と違うものの知らせは無視する */
export async function applySubscriptionChange(db: SupabaseClient, sub: StripeSub): Promise<boolean> {
  const { data, error } = await db
    .from('subscriptions')
    .select('user_id, plan')
    .eq('stripe_subscription_id', sub.id)
    .maybeSingle()
  check(error, 'subscriptions.select')
  if (!data) return false
  const { error: updateError } = await db.from('subscriptions').update(fields(sub)).eq('stripe_subscription_id', sub.id)
  check(updateError, 'subscriptions.update')
  await setSalonPlan(db, data.user_id as string, isUsable(sub.status) ? (data.plan as string) : 'free')
  return true
}
