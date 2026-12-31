/** どのお店の会員証を開いているか。店頭QRやメニューの ?salon= で決まり、次に開いたときのために端末へ覚えておく */

/** ?salon= がまだ無かったころの入口（鶴見店のQR・メニュー）のための既定値 */
export const DEFAULT_SALON_CODE = 'kirei-tsurumi'
const KEY = 'sr_pass_salon'
const CODE = /^[a-z0-9][a-z0-9-]{1,40}$/

let current: string | null = null

export function salonCodeFrom(search: string, saved: string | null): string {
  const q = new URLSearchParams(search)
  const asked = q.get('salon')
  if (asked && CODE.test(asked)) return asked
  // 店コードの付いていない登録用QR（?t=）は、鶴見店が以前に発行したもの
  if (q.get('t')) return DEFAULT_SALON_CODE
  return saved && CODE.test(saved) ? saved : DEFAULT_SALON_CODE
}

export function passSalonCode(): string {
  let saved = current
  try {
    saved = saved ?? localStorage.getItem(KEY)
  } catch {
    // 保存できない端末では、画面を開いている間だけ覚える
  }
  current = salonCodeFrom(window.location.search, saved)
  try {
    localStorage.setItem(KEY, current)
  } catch {}
  return current
}
