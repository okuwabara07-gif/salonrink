import type { NextRequest } from 'next/server'

const buckets = new Map<string, { count: number; resetAt: number }>()

/** 同じ相手からの連続実行を抑える（サーバー1台ごとの簡易制限）。超えたら false */
export function allowRequest(req: NextRequest, name: string, max: number, windowMs: number): boolean {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k)
  const key = `${name}:${ip}`
  const cur = buckets.get(key)
  if (!cur || now > cur.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  cur.count += 1
  return cur.count <= max
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
}
