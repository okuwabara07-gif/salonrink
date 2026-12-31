'use client'

import { useEffect, useState } from 'react'
import KarteView from '../_components/KarteView'
import LiffTabBar from '../_components/LiffTabBar'
import { PassHeader, PassNotice, PassPage } from '../_components/PassHeader'
import { useMycarte } from '../_lib/useMycarte'
import { fetchPass, type PassGet } from '../_lib/passApi'

/** マイカルテ：髪の記録だけの画面。ポイントや特典は会員証（/liff/pass）に置く */
export default function KartePage() {
  const { status, data, profile, message } = useMycarte()
  const [pass, setPass] = useState<PassGet | null>(null)
  const userId = profile?.userId

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetchPass(userId)
      .then((d) => {
        if (!cancelled) setPass(d)
      })
      .catch((e) => {
        // 会員証が読めなくても、カルテはそのまま出す
        console.warn('[Karte]', e instanceof Error ? e.message : e)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  return (
    <PassPage>
      <PassHeader title="マイカルテ" />
      <div style={{ flex: 1 }}>
        {status === 'loading' ? (
          <PassNotice text="読み込み中…" />
        ) : data ? (
          <KarteView data={data} pass={pass} />
        ) : (
          <PassNotice text={message ?? 'カルテを読み込めませんでした。時間をおいてもう一度お試しください。'} />
        )}
      </div>
      <div style={{ position: 'sticky', bottom: 0 }}>
        <LiffTabBar active="karte" />
      </div>
    </PassPage>
  )
}
