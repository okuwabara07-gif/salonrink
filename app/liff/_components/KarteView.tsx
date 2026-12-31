'use client'

import type { CSSProperties, ReactNode } from 'react'
import PassNavLink from './PassNavLink'
import { PASS_TOKENS as T } from './PassCard'
import { daysBetween, longDateTime, photoKindLabel, shortDate } from '../_lib/format'
import { passDateLabel, type PassGet } from '../_lib/passApi'
import type { Mycarte } from '../_lib/mycarteTypes'

const serif = 'var(--font-serif)'

const card: CSSProperties = {
  background: T.card,
  borderRadius: '18px',
  boxShadow: `0 1px 0 ${T.line}`,
  padding: '18px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
}

const outlineButton: CSSProperties = {
  border: `1.5px solid ${T.line}`,
  borderRadius: '99px',
  minHeight: '50px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '16px',
  fontWeight: 700,
}

const DIAGNOSES = [
  { key: 'hair', label: '髪質' },
  { key: 'scalp', label: '頭皮' },
  { key: 'gray', label: '白髪' },
]

export default function KarteView({ data, pass }: { data: Mycarte; pass: PassGet | null }) {
  const linked = pass?.linked ? pass : null
  const last = linked?.last_visit
    ? { at: linked.last_visit.date, label: passDateLabel(linked.last_visit.date), menu: linked.last_visit.menu, color: linked.last_visit.color_label }
    : data.last_visit
      ? { at: data.last_visit.datetime, label: longDateTime(data.last_visit.datetime), menu: data.last_visit.menu, color: null }
      : null
  const ago = last ? daysBetween(last.at, new Date().toISOString()) : null
  const next = linked?.next_reservation_at
    ? passDateLabel(linked.next_reservation_at)
    : data.next_reservation
      ? longDateTime(data.next_reservation.datetime)
      : null
  const comment = data.records.find((r) => r.stylist_comment) ?? null
  const photos = data.photos.filter((p) => p.signed_url && p.kind !== 'inspiration').slice(0, 6)
  const scores = DIAGNOSES.map((d) => ({ ...d, point: data.score_series[d.key]?.at(-1) ?? null }))
  const diagnosed = scores.some((s) => s.point)

  return (
    <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section style={card}>
        <Title right={ago != null ? `${ago}日前` : undefined}>前回のご来店</Title>
        {last ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <b style={{ fontSize: '20px', fontFamily: serif, fontWeight: 500 }}>{last.label}</b>
            {last.menu && <span style={{ fontSize: '16px', lineHeight: 1.6 }}>{last.menu}</span>}
            {last.color && <span style={{ fontSize: '16px', color: T.sub }}>カラー：{last.color}</span>}
          </div>
        ) : (
          <Empty>ご来店の記録は、まだありません。</Empty>
        )}
        {next && (
          <div style={{ background: T.surface, borderRadius: '12px', padding: '12px 14px', fontSize: '16px', lineHeight: 1.6 }}>
            次回のご予約：<b>{next}</b>
          </div>
        )}
        <PassNavLink
          href={linked ? '/liff/pass/memo' : '/liff/karte/request'}
          style={{ ...outlineButton, background: T.button, color: '#fff', border: 'none', minHeight: '54px' }}
        >
          今回のご希望を伝える
        </PassNavLink>
      </section>

      {comment && (
        <section style={card}>
          <Title right={shortDate(comment.commented_at ?? comment.created_at)}>美容師からのひとこと</Title>
          <span style={{ fontSize: '16px', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{comment.stylist_comment}</span>
          {comment.stylist_name && <span style={{ fontSize: '14px', color: T.sub }}>{comment.stylist_name}</span>}
        </section>
      )}

      <section style={card}>
        <Title right={photos.length ? `${data.storage.used}枚` : undefined}>髪の写真</Title>
        {photos.length ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {photos.map((p) => (
                <figure key={p.id} style={{ margin: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.signed_url ?? ''}
                    alt={`${photoKindLabel(p.kind)} ${shortDate(p.created_at)}`}
                    style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '12px', display: 'block', background: T.lineSoft }}
                  />
                  <figcaption style={{ fontSize: '14px', color: T.sub, marginTop: '4px' }}>{shortDate(p.created_at)}</figcaption>
                </figure>
              ))}
            </div>
            <PassNavLink href="/liff/records" style={outlineButton}>
              写真と記録をすべて見る
            </PassNavLink>
          </>
        ) : (
          <Empty>写真で髪の診断をすると、ここに残ります。</Empty>
        )}
      </section>

      <section style={card}>
        <Title>髪の診断</Title>
        {diagnosed && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            {scores.map((s) => (
              <div
                key={s.key}
                style={{ background: T.surface, borderRadius: '14px', padding: '12px 6px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '4px' }}
              >
                <span style={{ fontSize: '15px', color: T.sub }}>{s.label}</span>
                <span style={{ fontFamily: serif, fontSize: '28px', lineHeight: 1.1, color: s.point ? T.goldDeep : T.weak }}>
                  {s.point ? s.point.score : '−'}
                </span>
                <span style={{ fontSize: '13px', color: T.sub }}>{s.point ? shortDate(s.point.at) : 'まだ'}</span>
              </div>
            ))}
          </div>
        )}
        <PassNavLink href="/liff/diagnosis" style={outlineButton}>
          {diagnosed ? 'もう一度診断する' : '写真で診断する'}
        </PassNavLink>
      </section>

      <PassNavLink
        href="/liff/settings"
        style={{ ...card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: '60px' }}
      >
        <span style={{ fontSize: '16px', lineHeight: 1.6 }}>アレルギー・これまでの施術を登録する</span>
        <span style={{ fontSize: '20px', color: T.gold }}>›</span>
      </PassNavLink>
    </div>
  )
}

function Title({ children, right }: { children: ReactNode; right?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
      <h2 style={{ margin: 0, fontFamily: serif, fontSize: '18px', fontWeight: 500 }}>{children}</h2>
      {right && <span style={{ fontSize: '14px', color: T.sub }}>{right}</span>}
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <span style={{ fontSize: '16px', lineHeight: 1.7, color: T.sub }}>{children}</span>
}
