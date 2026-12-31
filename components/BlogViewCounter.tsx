'use client'

import { useEffect } from 'react'

// 同じ人が同じ記事を開き直しても、ブラウザを閉じるまでは1回だけ数える
export default function BlogViewCounter({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `blog-view:${slug}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // 保存できない環境では、そのまま数える
    }
    fetch('/api/blog/view', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug }),
      keepalive: true,
    }).catch(() => {})
  }, [slug])
  return null
}
