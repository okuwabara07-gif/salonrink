'use client'

import type { CSSProperties } from 'react'
import LiffTabBar from '../_components/LiffTabBar'
import PassCard from '../_components/PassCard'
import PassNavLink from '../_components/PassNavLink'
import { useHomeData } from './homeData'

const C = {
  bg: '#F3EEE5',
  card: '#FFFFFF',
  surface: '#F7F3EA',
  border: '#E5DDCF',
  ink: '#2E2A24',
  sub: '#5F584E',
  gold: '#8A6B2E',
}

const serif = 'var(--font-serif)'

const card: CSSProperties = {
  background: C.card,
  borderRadius: '18px',
  padding: '18px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  boxShadow: `0 1px 0 ${C.border}`,
}

const heading: CSSProperties = { margin: 0, fontFamily: serif, fontSize: '18px', fontWeight: 500 }

const LINKS = [
  { href: '/liff/store', label: 'ストア' },
  { href: '/liff/orders', label: '注文履歴' },
  { href: '/liff/plan', label: '写真を長く残す（有料プラン）' },
  { href: '/liff/settings', label: '設定・アレルギーの登録' },
]

/** ホーム：入口だけ。記録や診断の中身はマイカルテときろくで見る */
export default function HomePage() {
  const { lineUserId, visitSummary, diagnostics, newsItems } = useHomeData({
    placeholder: '#EFE8DA',
    gold: '#A98D4B',
    goldLight: '#C9B27C',
    goldLighter: '#E7DCC4',
  })

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: 'var(--font-sans)', color: C.ink, paddingBottom: '100px' }}>
      <div style={{ position: 'relative', height: '150px', overflow: 'hidden' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/miniapp-assets/home-hero.png" alt="" style={{ width: '100%', height: 'auto', marginTop: '-32px', display: 'block' }} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '60px',
            background: `linear-gradient(180deg, rgba(243,238,229,0), ${C.bg})`,
          }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/miniapp-assets/logo-cut.png" alt="SalonRink" style={{ position: 'absolute', left: '16px', top: '6px', width: '74px' }} />
      </div>

      <div style={{ padding: '8px 18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <PassCard lineUserId={lineUserId} />

        <PassNavLink
          href="/liff/karte"
          style={{ ...card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: '84px' }}
        >
          <span style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontFamily: serif, fontSize: '20px' }}>マイカルテ</span>
            {visitSummary.split(' ／ ').map((t) => (
              <span key={t} style={{ fontSize: '14px', color: C.sub }}>{t}</span>
            ))}
          </span>
          <span aria-hidden style={{ fontSize: '22px', color: C.gold }}>›</span>
        </PassNavLink>

        {newsItems.length > 0 && (
          <section style={card}>
            <h2 style={heading}>サロンからのお知らせ</h2>
            {newsItems.map((news, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '16px', lineHeight: 1.6 }}>{news.title}</span>
                <span style={{ fontSize: '14px', color: C.sub }}>{news.date}</span>
              </div>
            ))}
          </section>
        )}

        <section style={card}>
          <h2 style={heading}>診断・占い</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {diagnostics.map((item) => (
              <PassNavLink
                key={item.title}
                href={item.title.includes('占') ? '/liff/fortune' : '/liff/diagnosis'}
                style={{
                  background: C.surface,
                  borderRadius: '14px',
                  minHeight: '64px',
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '2px',
                }}
              >
                <span style={{ fontSize: '16px', fontWeight: 700 }}>{item.title}</span>
                {item.date && <span style={{ fontSize: '14px', color: C.sub }}>前回 {item.date}</span>}
              </PassNavLink>
            ))}
          </div>
        </section>

        <nav style={{ ...card, padding: '4px 18px', gap: 0 }}>
          {LINKS.map((l, i) => (
            <PassNavLink
              key={l.href}
              href={l.href}
              style={{
                minHeight: '56px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '16px',
                borderTop: i ? `1px solid ${C.border}` : 'none',
              }}
            >
              {l.label}
              <span aria-hidden style={{ fontSize: '20px', color: C.gold }}>›</span>
            </PassNavLink>
          ))}
        </nav>
      </div>

      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0 }}>
        <LiffTabBar active="home" />
      </div>
    </div>
  )
}
