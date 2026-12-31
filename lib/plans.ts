/**
 * SalonRink プラン定義・マッピング(単一の真実のソース / Phase2 canonical)
 *
 * 識別子は Stripeスラッグ basic/small/medium/free に統一。
 * - displayName  : 顧客UI/LP表記。2026-12-31から販売するのは「まるごと」(medium)だけ。Light / Standard は旧プラン
 * - stripeId     : Stripe内部名(price ID 環境変数キー) basic/small/medium/free
 * - dbValue      : salons.plan / subscriptions.plan ( = stripeId に統一 )
 * - price        : 月額(税込)
 * - aiQuota      : 月次AI生成上限(全api_type合計のハードキャップ)
 *
 * 旧DB値(freelance/standard/pro)は getPlanByDbValue でレガシー解決のみ対応。
 */

export const PLANS = {
  FREELANCE: {
    displayName: 'Light',
    stripeId: 'basic',
    dbValue: 'basic',
    price: 1980,
    currency: '¥',
    description: 'ソロオーナー向け',
    aiQuota: 200,
  },
  STANDARD: {
    displayName: 'Standard',
    stripeId: 'small',
    dbValue: 'small',
    price: 2980,
    currency: '¥',
    description: '小規模店舗向け',
    popular: true,
    aiQuota: 600,
  },
  PRO: {
    displayName: 'まるごと',
    stripeId: 'medium',
    dbValue: 'medium',
    price: 980,
    currency: '¥',
    description: 'AIの提案文とCSV取り込み',
    // 月980円で赤字にならない上限（1回の目安は約1円）
    aiQuota: 300,
  },
  FREE: {
    displayName: 'PASS',
    stripeId: 'free',
    dbValue: 'free',
    price: 0,
    currency: '¥',
    description: '会員証・髪の記録・来店前メモ・当日の来店一覧',
    aiQuota: 50,
  },
} as const

const LEGACY_DB_VALUE_ALIAS: Record<string, string> = {
  freelance: 'basic',
  standard: 'small',
  pro: 'medium',
  free: 'free',
}

/**
 * Stripe内部名（basic/small/medium/free）から
 * プラン定義オブジェクトを取得
 */
export function getPlanByStripeId(stripeId: string) {
  return Object.values(PLANS).find((p) => p.stripeId === stripeId)
}

/**
 * DB値から プラン定義オブジェクトを取得
 * 新DB値(basic/small/medium/free)を解決。旧値(freelance/standard/pro)もレガシー対応。
 */
export function getPlanByDbValue(dbValue: string) {
  const resolved = LEGACY_DB_VALUE_ALIAS[dbValue] ?? dbValue
  return Object.values(PLANS).find((p) => p.dbValue === resolved)
}

/**
 * AI月次枠を取得（DB値ベース。未知/未設定/null は FREE 相当=50）
 */
export function getAIQuotaByDbValue(dbValue: string | null | undefined): number {
  if (!dbValue) return PLANS.FREE.aiQuota
  const plan = getPlanByDbValue(dbValue)
  return plan?.aiQuota ?? PLANS.FREE.aiQuota
}

/**
 * プラン定義配列（表示順序）
 */
export const PLAN_ARRAY = [PLANS.FREELANCE, PLANS.STANDARD, PLANS.PRO, PLANS.FREE]

/**
 * 有料プランの配列（FREE除外）
 */
export const PAID_PLANS = [PLANS.FREELANCE, PLANS.STANDARD, PLANS.PRO]
