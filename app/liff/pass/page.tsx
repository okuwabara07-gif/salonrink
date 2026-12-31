'use client'

import { useEffect, useState } from 'react'
import LiffTabBar from '../_components/LiffTabBar'
import MemberCard from '../_components/MemberCard'
import { PassHeader, PassNotice, PassPage } from '../_components/PassHeader'
import { fetchPass, type PassGet } from '../_lib/passApi'
import { useRedirectIfUnlinked } from '../_lib/useRedirectIfUnlinked'
import { PASS_OUTSIDE_MESSAGE, usePassUser } from '../_lib/usePassUser'

export default function PassCardPage() {
  const user = usePassUser()
  const [data, setData] = useState<PassGet | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (user.status !== 'ready') return
    let cancelled = false
    fetchPass(user.userId)
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [user.status, user.userId])

  useRedirectIfUnlinked(data)

  let body
  if (user.status === 'outside') {
    body = <PassNotice text={PASS_OUTSIDE_MESSAGE} />
  } else if (failed) {
    body = <PassNotice text="会員証を読み込めませんでした。時間をおいてもう一度お試しください。" />
  } else if (!data) {
    body = <PassNotice text="読み込み中…" />
  } else if (!data.linked) {
    body = <PassNotice text="会員連携の画面へ移動します…" />
  } else {
    body = <MemberCard data={data} />
  }

  return (
    <PassPage>
      <PassHeader title="会員証" />
      <div style={{ flex: 1 }}>{body}</div>
      <div style={{ position: 'sticky', bottom: 0 }}>
        <LiffTabBar active="pass" />
      </div>
    </PassPage>
  )
}
