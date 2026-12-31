// pass-liff のレスポンス契約。docs/pass/pass-liff-api.md と 1:1 で対応させること。
import { lineToken } from './lineToken'
import { SR_FUNCTIONS_BASE } from './mycarteTypes'
import { passSalonCode } from './passSalon'


export type PassReward = { name: string; points_required: number }

export type PassHistoryReason =
  | 'purchase'
  | 'next_booking_bonus'
  | 'redeem'
  | 'migration'
  | 'adjust'
  | 'expire'

export type PassHistoryRow = {
  at: string
  reason: PassHistoryReason
  delta: number
  amount_yen: number | null
  note: string | null
}

export type PassReserveSource = 'salon' | 'user' | null
export type PassUserReserve = { salon_name: string | null; reserve_url: string }

/** 連携の有無に関わらず get が返す予約先まわりの項目 */
type PassReserveFields = {
  salon_name: string
  /** 名前だけで会員登録できるお店か */
  self_join: boolean
  /** 会員証のデザイン（lib/pass-theme.ts） */
  theme?: string | null
  /** 登録画面のあいさつ。お店が書いたもの */
  welcome?: string | null
  reserve_url: string | null
  reserve_source: PassReserveSource
  user_reserve: PassUserReserve | null
  points_enabled: boolean
}

export type PassUnlinked = { ok: true; salon_code: string; linked: false } & PassReserveFields

export type PassLinked = {
  ok: true
  salon_code: string
  linked: true
  customer_id: string
  customer_name: string | null
  balance: number
  expires_on: string | null
  has_pending_bonus: boolean
  next_reservation_at: string | null
  next_reward: (PassReward & { remaining: number }) | null
  redeemable: PassReward[]
  rewards: PassReward[]
  last_visit: { date: string; menu: string | null; color_label: string | null } | null
  history: PassHistoryRow[]
  rules: {
    yen_per_point: number
    next_booking_bonus: number
    expiry_months: number
    include_retail: boolean
    migration_bonus_points?: number | null
  }
} & PassReserveFields

export type PassGet = PassUnlinked | PassLinked

export type PassLinkResult =
  | { ok: true; linked: true; method: 'token' | 'manual' | 'existing' | 'join'; customer_id?: string; balance: number; migration_points: number }
  | { ok: true; linked: false; reason: 'token_invalid' | 'not_found' | 'ambiguous' | 'missing_params' | 'too_many' | 'not_available' }

export type PassMemoChoice = 'same' | 'brighter' | 'gray_concern' | 'photo'

export type PassMemoResult = {
  ok: true
  memo: { id: string; created_at: string }
  reservation_id: string | null
}

export type PassSetReserveResult = { ok: true } | { ok: false; reason: 'invalid_url' }

async function callPass<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SR_FUNCTIONS_BASE}/pass-liff`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ salon_code: passSalonCode(), line_access_token: lineToken(), ...body }),
  })
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok || !data || typeof data !== 'object' || !('ok' in data)) {
    const e = data as { error?: string } | null
    throw new Error(e?.error ?? `pass-liff ${res.status}`)
  }
  return data as T
}

export function fetchPass(lineUserId: string): Promise<PassGet> {
  return callPass<PassGet>({ action: 'get', line_user_id: lineUserId }).then((d) => {
    markPassLinked(d.linked)
    return d
  })
}

export function linkPass(
  lineUserId: string,
  params: { token: string } | { name: string; phone4: string },
): Promise<PassLinkResult> {
  return callPass<PassLinkResult>({ action: 'link', line_user_id: lineUserId, ...params })
}

/** 名前だけの会員登録（self_join のお店） */
export function joinPass(lineUserId: string, name: string): Promise<PassLinkResult> {
  return callPass<PassLinkResult>({ action: 'join', line_user_id: lineUserId, name })
}

export function sendPassMemo(
  lineUserId: string,
  params: { choice: PassMemoChoice; memo_text?: string; concerns?: string[] },
): Promise<PassMemoResult> {
  return callPass<PassMemoResult>({ action: 'memo', line_user_id: lineUserId, ...params })
}

/** reserve_url を空で送ると登録を削除する */
export function setPassReserve(
  lineUserId: string,
  params: { salon_name: string; reserve_url: string },
): Promise<PassSetReserveResult> {
  return callPass<PassSetReserveResult>({ action: 'set_reserve', line_user_id: lineUserId, ...params })
}

/** 予約先として受け付ける URL か（https:// で始まる） */
export function isReserveUrl(value: string): boolean {
  if (!/^https:\/\/\S+$/.test(value)) return false
  try {
    return new URL(value).hostname.includes('.')
  } catch {
    return false
  }
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

/** "2026-09-01" や ISO 日時を JST の「9/1（月）」にする */
export function passDateLabel(value: string): string {
  const d = new Date(value.length === 10 ? `${value}T00:00:00+09:00` : value)
  const jst = new Date(d.getTime() + 9 * 3600 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}（${WEEKDAYS[jst.getUTCDay()]}）`
}

/** 有効期限が今日から30日以内か */
export function isExpiringSoon(expiresOn: string | null, now = new Date()): boolean {
  if (!expiresOn) return false
  const end = new Date(`${expiresOn}T23:59:59+09:00`).getTime()
  const diff = end - now.getTime()
  return diff >= 0 && diff <= 30 * 24 * 3600 * 1000
}

/** "2026-10-29" → "2026/10/29まで（あと30日）" */
export function expiryLabel(expiresOn: string, now = new Date()): string {
  const end = new Date(`${expiresOn}T00:00:00+09:00`).getTime()
  const todayJst = new Date(now.getTime() + 9 * 3600 * 1000)
  const today = Date.UTC(todayJst.getUTCFullYear(), todayJst.getUTCMonth(), todayJst.getUTCDate()) - 9 * 3600 * 1000
  const days = Math.max(0, Math.round((end - today) / (24 * 3600 * 1000)))
  return `${expiresOn.replace(/-/g, '/')}まで（あと${days}日）`
}

/** 特典名の短縮表記（進捗バー下のラベル用） */
export function shortRewardName(name: string): string {
  return name.replace(/トリートメント$/, '')
}

const LINKED_KEY = 'sr_pass_linked'

function markPassLinked(linked: boolean) {
  try {
    if (linked) localStorage.setItem(LINKED_KEY, '1')
    else localStorage.removeItem(LINKED_KEY)
  } catch {
    // 保存できない端末ではタブが出ないだけ
  }
}

/** この端末で会員証を使っているか。タブの出し分けだけに使う */
export function isPassLinkedHere(): boolean {
  try {
    return localStorage.getItem(LINKED_KEY) === '1'
  } catch {
    return false
  }
}
