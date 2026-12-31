'use client'

import { useState } from 'react'
import { PASS_THEMES, PASS_WORDS, toPassWords, type PassTheme, type PassWordKey, type PassWords } from '@/lib/pass-theme'
import { createClient } from '@/lib/supabase/client'

// 文字の大きさはPOPの幅に合わせる（画面でもA4でも同じ見え方）。印刷するのはPOPだけ
const CSS = `
.sr-pop{position:relative;width:min(100%,420px);aspect-ratio:210/297;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;container-type:inline-size;box-shadow:0 6px 24px rgba(60,40,20,.16);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sr-pop .ph{width:100%;object-fit:cover;display:block}
.sr-pop .tx{flex:1;min-height:0;display:flex;align-items:center;gap:6cqw;padding:0 7cqw}
.sr-pop .qr{width:32cqw;flex:none;box-sizing:border-box}
.sr-pop .wd{flex:1;min-width:0}
.sr-pop strong{display:block;font-size:6cqw;line-height:1.45;font-family:var(--font-serif);font-weight:500}
.sr-pop .ld{margin-top:2.4cqw;font-size:2.8cqw;line-height:1.7}
.sr-pop b{display:block;word-break:keep-all;margin-top:1.2cqw;font-size:3.2cqw;overflow-wrap:anywhere}
.sr-pop.salon{background:#FFFDF9;color:#241F1A}
.sr-pop.salon .ph{height:62%}
.sr-pop.evening{background:#2B1A0F;color:#fff}
.sr-pop.evening .ph{position:absolute;inset:0;height:100%}
.sr-pop.evening .tx{position:absolute;inset:auto 0 0;flex-direction:row-reverse;align-items:flex-end;padding:30cqw 7cqw 8cqw;background:linear-gradient(180deg,rgba(43,26,15,0),rgba(43,26,15,.86) 55%)}
.sr-pop.evening .qr{width:29cqw;background:#fff;padding:1.4cqw}
.sr-pop.evening strong{font-size:7.4cqw;font-weight:700;line-height:1.35}
.sr-pop.mirror{background:#1F4A40;color:#fff}
.sr-pop.mirror .ph{height:56.6%}
.sr-pop.mirror .tx{flex-direction:row-reverse}
.sr-pop.mirror .qr{width:30cqw;background:#fff;padding:1.4cqw}
.sr-pop.mirror strong{font-family:inherit;font-weight:800;font-size:6.2cqw}
@media print{
  @page{size:A4;margin:0}
  html,body{height:297mm;overflow:hidden}
  body *{visibility:hidden}
  .sr-pop,.sr-pop *{visibility:visible}
  .sr-pop{position:fixed;inset:0;width:210mm;height:297mm;max-width:none;box-shadow:none}
}`

const HEADLINE: Record<PassTheme, string> = { salon: PASS_WORDS.headline.presets[0], evening: PASS_WORDS.headline.presets[1], mirror: PASS_WORDS.headline.presets[2] }
const KEYS = Object.keys(PASS_WORDS) as PassWordKey[]

/** 見出しの大きさ（cqw）。いちばん長い行が枠に収まるまで小さくする */
function headSize(text: string, theme: PassTheme) {
  const longest = Math.max(...text.split('\n').map((l) => [...l].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.6 : 1), 0)))
  // 小さくしすぎない。それでも入らない長さは折り返す
  return Math.max(4, Math.min({ salon: 6, evening: 7.4, mirror: 6.2 }[theme], (theme === 'evening' ? 50 : 47) / longest))
}

export default function PopStudio({ salonId, salonName, qr, initial, initialWords }: { salonId: string; salonName: string; qr: string; initial: PassTheme; initialWords: PassWords }) {
  const [theme, setTheme] = useState(initial)
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle')

  const [words, setWords] = useState<PassWords>(initialWords)
  const [wordState, setWordState] = useState<'idle' | 'dirty' | 'busy' | 'saved' | 'error'>('idle')
  const shown = toPassWords(words)
  const headline = shown.headline ?? HEADLINE[theme]
  const lead = shown.lead ?? PASS_WORDS.lead.presets[0]
  const usual: Record<PassWordKey, string> = { headline: HEADLINE[theme], lead: PASS_WORDS.lead.presets[0], welcome: `${salonName}へ\nようこそ` }

  const write = (k: PassWordKey, v: string) => {
    setWords((w) => ({ ...w, [k]: v }))
    setWordState('dirty')
  }
  async function saveWords() {
    setWordState('busy')
    const clean = toPassWords(words)
    const { data, error } = await createClient().from('pass_programs').update({ words: clean }).eq('salon_id', salonId).select('salon_id')
    if (error || !data?.length) return setWordState('error')
    setWords(clean)
    setWordState('saved')
  }

  async function choose(next: PassTheme) {
    if (next === theme || state === 'busy') return
    const before = theme
    setTheme(next)
    setState('busy')
    const { data, error } = await createClient().from('pass_programs').update({ theme: next }).eq('salon_id', salonId).select('salon_id')
    if (error || !data?.length) {
      setTheme(before)
      setState('error')
    } else setState('saved')
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <style>{CSS}</style>
      <fieldset style={{ border: 'none', margin: 0, padding: 0, maxWidth: 420 }}>
        <legend style={{ fontSize: 18, fontWeight: 700, padding: 0, marginBottom: 8 }}>デザイン</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
          {PASS_THEMES.map((t) => {
            const on = t.key === theme
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={on}
                onClick={() => void choose(t.key)}
                style={{ padding: 0, border: `3px solid ${on ? '#2F6FC4' : '#E3E9F1'}`, borderRadius: 12, overflow: 'hidden', background: '#fff', cursor: 'pointer', textAlign: 'left', color: '#1F2A37' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/pass/${t.key}.jpg`} alt="" style={{ width: '100%', height: 72, objectFit: 'cover', display: 'block' }} />
                <span style={{ display: 'block', padding: '8px 8px 10px', fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}>
                  {t.label}
                  <span style={{ display: 'block', fontWeight: 400, fontSize: 12, color: '#4A5565', marginTop: 2 }}>{t.note}</span>
                </span>
              </button>
            )
          })}
        </div>
        <p role="status" style={{ margin: '8px 0 0', minHeight: 22, fontSize: 13, color: state === 'error' ? '#A0522D' : '#4A5565' }}>
          {state === 'busy' ? '保存しています…' : state === 'saved' ? '保存しました。お客様の会員証も切り替わりました。' : state === 'error' ? '保存できませんでした。もう一度お試しください。' : 'お客様の会員証も、同じデザインになります。'}
        </p>
      </fieldset>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 420 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>言葉</h2>
        {KEYS.map((key) => {
          const w = PASS_WORDS[key]
          const value = words[key] ?? ''
          return (
            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label htmlFor={`word-${key}`} style={{ fontSize: 14, fontWeight: 700 }}>{w.label}</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {w.presets.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={value === t}
                    onClick={() => write(key, t)}
                    style={{ minHeight: 36, padding: '6px 12px', borderRadius: 8, fontSize: 13, lineHeight: 1.4, cursor: 'pointer', textAlign: 'left', color: '#1F2A37', background: value === t ? '#E4EEFB' : '#fff', border: `1.5px solid ${value === t ? '#2F6FC4' : '#D3DCE8'}` }}
                  >
                    {t.replace(/\n/g, '')}
                  </button>
                ))}
              </div>
              <textarea
                id={`word-${key}`}
                value={value}
                rows={w.lines}
                maxLength={w.max}
                placeholder={usual[key]}
                onChange={(e) => write(key, e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: '1.5px solid #D3DCE8', fontSize: 16, lineHeight: 1.6, fontFamily: 'inherit', color: '#1F2A37', resize: 'vertical' }}
              />
              <span style={{ fontSize: 12, color: '#4A5565' }}>自由に書けます。{w.lines}行・{w.max}文字まで。空にすると最初の言葉に戻ります。</span>
            </div>
          )
        })}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            disabled={wordState === 'busy' || wordState === 'idle'}
            onClick={() => void saveWords()}
            style={{ minHeight: 48, padding: '0 22px', borderRadius: 14, border: 'none', fontSize: 15, fontWeight: 700, cursor: 'pointer', background: wordState === 'idle' ? '#B9C6D8' : '#2F6FC4', color: '#fff' }}
          >
            {wordState === 'busy' ? '保存中…' : '言葉を保存する'}
          </button>
          <span role="status" style={{ fontSize: 13, color: wordState === 'error' ? '#A0522D' : '#4A5565' }}>
            {wordState === 'dirty' ? 'まだ保存していません' : wordState === 'saved' ? '保存しました' : wordState === 'error' ? '保存できませんでした。もう一度お試しください。' : ''}
          </span>
        </div>
      </div>
      <div className={`sr-pop ${theme}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ph" src={`/pass/pop-${theme}.jpg`} alt="" />
        <div className="tx">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="qr" src={qr} alt="会員登録用のQRコード" />
          <div className="wd">
            <strong style={{ whiteSpace: 'pre-line', fontSize: `${headSize(headline, theme)}cqw` }}>{headline}</strong>
            <div className="ld" style={{ whiteSpace: 'pre-line' }}>{lead}</div>
            <b>{salonName}</b>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => window.print()}
        style={{ minHeight: 48, padding: '0 22px', borderRadius: 14, border: 'none', fontSize: 15, fontWeight: 700, cursor: 'pointer', background: '#2F6FC4', color: '#fff', maxWidth: 420 }}
      >
        A4で印刷する
      </button>
    </section>
  )
}
