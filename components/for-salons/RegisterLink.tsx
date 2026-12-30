'use client'

// 広告・SNSのUTMを登録ページへ引き継ぐ。UTMが無いときは、このページ名を campaign に入れる
export default function RegisterLink({ from, children }: { from: string; children: React.ReactNode }) {
  const carryUtm = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const now = new URLSearchParams(window.location.search)
    if (!now.get('utm_source')) return
    const next = new URLSearchParams()
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const v = now.get(k)
      if (v) next.set(k, v)
    }
    e.currentTarget.href = `/register?${next}`
  }
  return (
    <a href={`/register?utm_source=site&utm_medium=landing&utm_campaign=${from}`} onClick={carryUtm} className="fs-cta">
      {children}
    </a>
  )
}
