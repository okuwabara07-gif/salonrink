import type { CSSProperties, ReactNode } from 'react'
import type { PassTheme } from '@/lib/pass-theme'

const serif = 'var(--font-serif)'

/** デザインごとの色と形。line は枠線と入力欄の下線 */
export const LOOK: Record<PassTheme, { bg: string; ink: string; sub: string; line: string; main: string; onMain: string; radius: string; focus: string; title: CSSProperties }> = {
  salon: { bg: '#FFFDF9', ink: '#241F1A', sub: '#5B4C40', line: '#A65F2B', main: '#A65F2B', onMain: '#fff', radius: '99px', focus: '66% 50%', title: { fontFamily: serif, fontWeight: 500 } },
  evening: { bg: '#2B1A0F', ink: '#fff', sub: '#EAD9C6', line: '#E9B872', main: '#E9B872', onMain: '#2B1A0A', radius: '10px', focus: '38% 30%', title: { fontFamily: serif, fontWeight: 700 } },
  mirror: { bg: '#fff', ink: '#16211D', sub: '#4C5A55', line: '#1F4A40', main: '#1F4A40', onMain: '#fff', radius: '4px', focus: '18% 45%', title: { fontWeight: 800 } },
}

export function joinButton(theme: PassTheme, outline = false): CSSProperties {
  const l = LOOK[theme]
  return {
    background: outline ? 'transparent' : l.main,
    color: outline ? l.ink : l.onMain,
    border: `1.5px solid ${l.line}`,
    borderRadius: l.radius,
    minHeight: '58px',
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px',
    fontWeight: 700,
  }
}

/** 上に写真、下に用件。名前だけで登録できるお店の画面はすべてこの形 */
export function JoinFrame({ theme, photo, title, children }: { theme: PassTheme; photo: string; title: ReactNode; children: ReactNode }) {
  const l = LOOK[theme]
  const over = theme === 'evening'
  return (
    <div style={{ background: l.bg, color: l.ink, flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'relative', height: over ? `calc(${photo} + 130px)` : photo, minHeight: '180px', flex: 'none' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/pass/${theme}.jpg`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: l.focus, display: 'block' }} />
        {over && <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(43,26,15,0) 45%, rgba(43,26,15,.72) 78%, ${l.bg})` }} />}
      </div>
      <div style={{ position: 'relative', marginTop: over ? '-130px' : 0, padding: '26px 26px 34px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h1 style={{ margin: 0, fontSize: '29px', lineHeight: 1.4, wordBreak: 'keep-all', overflowWrap: 'anywhere', ...l.title }}>{title}</h1>
        {children}
      </div>
    </div>
  )
}

/** 「鏡の前」の会員証。カードの形で見せる */
export function MirrorCard({ salon, name, children }: { salon: string; name: string | null; children: ReactNode }) {
  return (
    <div style={{ background: '#E6ECE8', flex: 1, padding: '28px 20px 34px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ background: '#1F4A40', color: '#fff', borderRadius: '16px', overflow: 'hidden', display: 'flex', minHeight: '226px' }}>
        <div style={{ flex: 1, minWidth: 0, padding: '22px 14px 20px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '20px' }}>
          <h1 style={{ margin: 0, fontSize: '21px', fontWeight: 800, lineHeight: 1.45, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{salon}</h1>
          <span style={{ fontSize: '20px', fontWeight: 700, lineHeight: 1.4, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
            <span style={{ display: 'block', fontSize: '14px', fontWeight: 400, color: '#BCD3CA' }}>会員</span>
            {name ? `${name} 様` : '登録済み'}
          </span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pass/mirror.jpg" alt="" style={{ width: '50%', objectFit: 'cover', objectPosition: '37% 60%', display: 'block', flex: 'none' }} />
      </div>
      {children}
    </div>
  )
}
