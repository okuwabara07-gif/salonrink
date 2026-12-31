'use client'

import { useState } from 'react'
import { PASS_TOKENS as T } from './PassCard'
import { toPassTheme } from '@/lib/pass-theme'
import { joinButton, JoinFrame, LOOK, MirrorCard } from './JoinView'
import PassNavLink from './PassNavLink'
import PassReserveButton, { PassReserveEditLink } from './PassReserveButton'
import {
  expiryLabel,
  isExpiringSoon,
  passDateLabel,
  type PassHistoryRow,
  type PassLinked,
} from '../_lib/passApi'

const serif = 'var(--font-serif)'

const card = {
  background: T.card,
  borderRadius: '16px',
  boxShadow: `0 1px 0 ${T.line}`,
} as const

function shortDate(iso: string): string {
  const jst = new Date(new Date(iso).getTime() + 9 * 3600 * 1000)
  return `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}`
}

function historyLabel(h: PassHistoryRow): string {
  switch (h.reason) {
    case 'purchase':
      return h.amount_yen != null ? `ご来店（${h.amount_yen.toLocaleString('ja-JP')}円）` : 'ご来店'
    case 'next_booking_bonus':
      return '次回予約ボーナス'
    case 'redeem':
      return `${h.note ?? '特典'}交換`
    case 'migration':
      return '紙カードから移行'
    case 'adjust':
      return '調整'
    case 'expire':
      return '有効期限切れ'
  }
}

function exchangeNote(rewards: PassLinked['rewards']): string {
  const ps = rewards.map((r) => r.points_required).sort((a, b) => a - b)
  if (ps.length >= 2) {
    return `${ps[0]}Pで使うか、${ps[ps.length - 1]}Pまで貯めるかを選べます。`
  }
  return ''
}

type Tab = 'rewards' | 'history' | 'rules'

const TABS: { key: Tab; label: string }[] = [
  { key: 'rewards', label: '特典' },
  { key: 'history', label: '履歴' },
  { key: 'rules', label: 'ルール' },
]

/** 会員証だけの画面。髪の記録や来店前の希望はマイカルテ（/liff/karte）に置く */
export default function MemberCard({ data }: { data: PassLinked }) {
  const [tab, setTab] = useState<Tab>('rewards')
  const points = data.points_enabled !== false
  if (!points) {
    const theme = toPassTheme(data.theme)
    const actions = (
      <>
        <PassReserveButton data={data} style={{ ...joinButton(theme), marginTop: '6px' }} />
        <PassNavLink href="/liff/pass/memo" style={joinButton(theme, true)}>
          来店前に希望を伝える
        </PassNavLink>
        {data.reserve_source !== 'salon' && (
          <div style={{ background: '#fff', borderRadius: '10px' }}>
            <PassReserveEditLink data={data} />
          </div>
        )}
      </>
    )
    if (theme === 'mirror') return <MirrorCard salon={data.salon_name} name={data.customer_name}>{actions}</MirrorCard>
    return (
      <JoinFrame theme={theme} photo="42vh" title={data.salon_name}>
        <span style={{ fontSize: '19px', color: LOOK[theme].sub }}>{data.customer_name ? `${data.customer_name} 様の会員証` : '会員証'}</span>
        {actions}
      </JoinFrame>
    )
  }
  return (
    <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Card data={data} points={points} />
      {points && <BookingBonus data={data} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <PassReserveButton data={data} />
        {data.reserve_source !== 'salon' && <PassReserveEditLink data={data} />}
      </div>
      {points && (
        <>
          <div role="tablist" style={{ display: 'flex', borderBottom: `1px solid ${T.line}` }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                style={{
                  flex: 1,
                  minHeight: '50px',
                  background: 'none',
                  border: 'none',
                  borderBottom: `3px solid ${tab === t.key ? T.goldDeep : 'transparent'}`,
                  fontSize: '16px',
                  fontWeight: 700,
                  color: tab === t.key ? T.goldDeep : T.weak,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'rewards' && <Rewards data={data} />}
          {tab === 'history' && <History data={data} />}
          {tab === 'rules' && <Rules data={data} />}
        </>
      )}
    </div>
  )
}

function Card({ data, points }: { data: PassLinked; points: boolean }) {
  const top = [...data.redeemable].sort((a, b) => b.points_required - a.points_required)[0] ?? null
  const goal = data.next_reward?.points_required ?? top?.points_required ?? null
  const pct = goal ? Math.min(100, (data.balance / goal) * 100) : 0
  return (
    <div
      style={{
        background: '#3A302A',
        color: '#FBF8F1',
        borderRadius: '20px',
        padding: '22px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        boxShadow: '0 8px 20px rgba(58,48,42,.18)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px' }}>
        <span style={{ fontFamily: serif, fontSize: '20px', fontWeight: 500 }}>{data.salon_name}</span>
        <span style={{ fontSize: '14px', color: '#D9BE94' }}>会員証</span>
      </div>
      {points ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontFamily: serif, fontSize: '68px', lineHeight: 1 }}>{data.balance}</span>
            <span style={{ fontFamily: serif, fontSize: '24px' }}>P</span>
          </div>
          {goal != null && (
            <div style={{ height: '8px', borderRadius: '99px', background: 'rgba(255,255,255,.18)' }}>
              <div style={{ height: '100%', width: `${pct}%`, borderRadius: '99px', background: '#D9BE94' }} />
            </div>
          )}
          <span style={{ fontSize: '16px', lineHeight: 1.6 }}>
            {top && <b>{top.name}と交換できます。</b>}
            {data.next_reward && (
              <>
                {top && <br />}
                {data.next_reward.name}まで <b style={{ color: '#EBCF9F' }}>あと{data.next_reward.remaining}P</b>
              </>
            )}
          </span>
          {data.expires_on && (
            <span style={{ fontSize: '14px', color: isExpiringSoon(data.expires_on) ? '#F3B9A6' : '#D8CBB9' }}>
              有効期限 {isExpiringSoon(data.expires_on) ? expiryLabel(data.expires_on) : data.expires_on.replace(/-/g, '/')}
            </span>
          )}
        </>
      ) : (
        <span style={{ fontSize: '16px' }}>会員登録済みです</span>
      )}
    </div>
  )
}

function BookingBonus({ data }: { data: PassLinked }) {
  const bonus = data.rules?.next_booking_bonus ?? 0
  if (!bonus) return null
  const when = data.next_reservation_at ? `${passDateLabel(data.next_reservation_at)} ` : ''
  return (
    <div style={{ ...card, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
      <span style={{ fontFamily: serif, fontSize: '22px', color: T.goldDeep, flex: 'none' }}>+{bonus}P</span>
      <span style={{ fontSize: '16px', lineHeight: 1.6 }}>
        {data.has_pending_bonus ? `${when}ご予約済み。ご来店時に付きます` : 'ご来店当日に次回のご予約をすると、次のご来店時に付きます'}
      </span>
    </div>
  )
}

function Rewards({ data }: { data: PassLinked }) {
  const rewards = [...data.rewards].sort((a, b) => a.points_required - b.points_required)
  const redeemableP = new Set(data.redeemable.map((r) => r.points_required))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {rewards.map((r) => {
        const ok = redeemableP.has(r.points_required)
        return (
          <div key={r.points_required} style={{ ...card, padding: '16px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: ok ? '#3A302A' : T.surface,
                color: ok ? '#FBF8F1' : T.goldDeep,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: serif,
                fontSize: '20px',
                flex: 'none',
              }}
            >
              {r.points_required}P
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: '16px', fontWeight: 700, lineHeight: 1.5 }}>{r.name}</span>
              <span style={{ fontSize: '15px', color: ok ? T.goldDeep : T.sub }}>
                {ok ? '交換できます' : `あと${r.points_required - data.balance}Pで交換できます`}
              </span>
            </div>
          </div>
        )
      })}
      <span style={{ fontSize: '15px', lineHeight: 1.7, color: T.sub }}>
        交換はお会計時にスタッフへお伝えください。{exchangeNote(rewards)}
      </span>
    </div>
  )
}

function History({ data }: { data: PassLinked }) {
  const rows = data.history.slice(0, 20)
  return (
    <div style={{ ...card, padding: '0 16px' }}>
      {rows.length === 0 && (
        <div style={{ minHeight: '60px', display: 'flex', alignItems: 'center', fontSize: '16px', color: T.sub }}>
          まだ履歴はありません
        </div>
      )}
      {rows.map((h, i) => (
        <div
          key={`${h.at}-${h.reason}-${i}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            minHeight: '60px',
            borderBottom: i < rows.length - 1 ? `1px solid ${T.lineSoft}` : 'none',
          }}
        >
          <span style={{ fontSize: '15px', color: T.sub, width: '48px', flex: 'none' }}>{shortDate(h.at)}</span>
          <span style={{ fontSize: '16px', flex: 1, lineHeight: 1.5 }}>{historyLabel(h)}</span>
          <span style={{ fontFamily: serif, fontSize: '19px', color: h.delta >= 0 ? T.goldDeep : T.sub, whiteSpace: 'nowrap' }}>
            {h.delta >= 0 ? `+${h.delta}P` : `−${Math.abs(h.delta)}P`}
          </span>
        </div>
      ))}
    </div>
  )
}

function Rules({ data }: { data: PassLinked }) {
  const rules = data.rules
  const rows = [
    {
      k: 'たまり方',
      v: `お会計${rules.yen_per_point.toLocaleString('ja-JP')}円ごとに1P（${rules.include_retail ? '施術・店販ともに対象' : '施術が対象'}）`,
    },
    { k: '次回予約', v: `ご来店当日に次回のご予約をされると、次回ご来店時に+${rules.next_booking_bonus}P` },
    { k: '交換方法', v: 'お会計時にスタッフへお伝えください' },
    { k: '有効期限', v: `最終ご来店日から${rules.expiry_months}ヶ月` },
    ...(rules.migration_bonus_points
      ? [{ k: '紙のカードをお持ちの方', v: `この会員証へ移行すると+${rules.migration_bonus_points}P（1回だけ）` }]
      : []),
  ]
  return (
    <div style={{ ...card, padding: '4px 16px' }}>
      {rows.map((ru, i) => (
        <div
          key={ru.k}
          style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '12px 0', borderTop: i ? `1px solid ${T.lineSoft}` : 'none' }}
        >
          <span style={{ fontSize: '14px', color: T.sub }}>{ru.k}</span>
          <span style={{ fontSize: '16px', lineHeight: 1.65 }}>{ru.v}</span>
        </div>
      ))}
    </div>
  )
}
