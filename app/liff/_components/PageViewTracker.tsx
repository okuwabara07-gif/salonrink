'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { track } from '../_lib/track'

/** /liff 配下の画面表示を1回ずつ記録する（クエリ文字列は送らない） */
export default function PageViewTracker() {
  const pathname = usePathname()
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (!pathname || last.current === pathname) return
    last.current = pathname
    track('page_view', { path: pathname })
  }, [pathname])

  return null
}
