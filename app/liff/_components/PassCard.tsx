'use client'

import { useEffect, useState } from 'react'
import PassNavLink from './PassNavLink'
import { fetchPass, type PassGet, type PassLinked } from '../_lib/passApi'

export const PASS_TOKENS = {
  bg: '#F3EEE5',
  card: '#FFFFFF',
  surface: '#F7F3EA',
  line: '#E5DDCF',
  lineSoft: '#EFE8DA',
  text: '#2E2A24',
  sub: '#5F584E',
  weak: '#7A7266',
  gold: '#A98D4B',
  goldDeep: '#8A6B2E',
  goldFrame: '#C9B27C',
  goldPale: '#E7DCC4',
  button: '#1B1815',
  noticeBg: '#FBF1ED',
  noticeLine: '#D9B3A6',
  noticeText: '#8E5744',
}

const T = PASS_TOKENS
const serif = 'var(--font-serif)'

const primaryButton = {
  background: T.button,
  color: '#fff',
  borderRadius: '99px',
  minHeight: '52px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '16px',
  fontWeight: 700,
} as const

/**
 * 連携済みなら会員証への入口だけを出す（中身は /liff/pass）。未連携は URL に ?t= / ?salon= があるときだけ連携ボタンを出し、
 * それ以外（一般ユーザー・PASS未導入・LINE外・取得失敗）は何も出さない。
 */
export default function PassCard({ lineUserId }: { lineUserId: string | null | undefined }) {
  const [data, setData] = useState<PassGet | null>(null)
  const [linkHref, setLinkHref] = useState<string | null>(null)

  useEffect(() => {
    if (!lineUserId) return
    let cancelled = false
    fetchPass(lineUserId)
      .then((d) => {
        if (cancelled) return
        if (!d.linked) {
          const q = new URLSearchParams(window.location.search)
          const token = q.get('t')
          if (!token && !q.get('salon')) return
          setLinkHref(token ? `/liff/pass/link?t=${encodeURIComponent(token)}` : '/liff/pass/link')
        }
        setData(d)
      })
      .catch((e) => {
        console.warn('[PassCard]', e instanceof Error ? e.message : e)
      })
    return () => {
      cancelled = true
    }
  }, [lineUserId])

  if (!data) return null
  return <PassCardView data={data} linkHref={linkHref ?? '/liff/pass/link'} />
}

export function PassCardView({ data, linkHref }: { data: PassGet; linkHref: string }) {
  if (data.linked) return <LinkedEntry data={data} />
  return (
    <div
      style={{
        background: T.card,
        borderRadius: '18px',
        boxShadow: `0 1px 0 ${T.line}`,
        padding: '20px 18px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        color: T.text,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
        <span
          style={{
            fontFamily: serif,
            fontSize: '17px',
            fontWeight: 500,
            whiteSpace: 'nowrap',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {data.salon_name} 会員証
        </span>
      </div>

      <UnlinkedBody href={linkHref} join={data.self_join} points={data.points_enabled} />
    </div>
  )
}

function UnlinkedBody({ href, join, points }: { href: string; join: boolean; points: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        background: T.surface,
        borderRadius: '14px',
        padding: '18px 16px',
      }}
    >
      <span style={{ fontSize: '16px', lineHeight: 1.75 }}>
        {join ? 'お名前だけで登録できます。紙のカードはいりません。' : 'お店の会員情報と連携すると、会員証と前回のカラーが見られます。'}
      </span>
      <PassNavLink href={href} style={primaryButton}>
        {join ? '会員証を作る' : 'お店の会員情報と連携する'}
      </PassNavLink>
      {points && (
        <span style={{ fontSize: '14px', color: T.sub, lineHeight: 1.7 }}>
          紙のポイントカードをお持ちの方には、移行の特典ポイントがあります
        </span>
      )}
    </div>
  )
}

function LinkedEntry({ data }: { data: PassLinked }) {
  return (
    <PassNavLink
      href="/liff/pass"
      style={{
        background: '#3A302A',
        color: '#FBF8F1',
        borderRadius: '18px',
        minHeight: '76px',
        padding: '16px 18px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
      }}
    >
      <span style={{ fontFamily: serif, fontSize: '18px' }}>会員証</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        {data.points_enabled !== false && (
          <span style={{ fontFamily: serif, fontSize: '28px', lineHeight: 1 }}>
            {data.balance}
            <span style={{ fontSize: '16px' }}> P</span>
          </span>
        )}
        <span style={{ fontSize: '20px', color: '#D9BE94' }}>›</span>
      </span>
    </PassNavLink>
  )
}
