'use client'

import liff from '@line/liff'

// 新LIFF画面の利用記録。旧 miniapp.html の track() と同じ user_events に書く。
// 2026-08-30 の /liff/home 切替時に記録処理が移植されておらず、以降の記録が途絶えていた。
const SESSION_KEY = 'sr_diag_session'

let memorySession: string | null = null

/** 診断と利用記録で共通のセッションID */
export function liffSessionId(): string {
  try {
    let v = localStorage.getItem(SESSION_KEY)
    if (!v) {
      v = crypto.randomUUID()
      localStorage.setItem(SESSION_KEY, v)
    }
    return v
  } catch {
    memorySession ??= 'anon-' + Math.random().toString(36).slice(2, 10)
    return memorySession
  }
}

function currentUserId(): string | null {
  try {
    return liff.getContext()?.userId ?? null
  } catch {
    return null
  }
}

/** 失敗しても画面の動作は止めない。event は50字、kind は30字まで（DBの制約）。 */
export function track(event: string, props: Record<string, string | number | boolean> = {}): void {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key || typeof window === 'undefined') return
  const kind = typeof props.kind === 'string' ? props.kind.slice(0, 30) : null
  void fetch(`${url.trim()}/rest/v1/user_events`, {
    method: 'POST',
    keepalive: true,
    headers: {
      apikey: key.trim(),
      authorization: `Bearer ${key.trim()}`,
      'content-type': 'application/json',
      prefer: 'return=minimal',
    },
    body: JSON.stringify({
      line_user_id: currentUserId(),
      session_id: liffSessionId(),
      event: event.slice(0, 50),
      kind,
      props,
    }),
  }).catch(() => {})
}
