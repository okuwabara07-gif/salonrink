'use client'

import { useEffect, useState } from 'react'
import liff from '@line/liff'
import type {
  PreCounselingAnswersHint,
  ConcernType,
  MoodType,
  AllergyType,
} from '@/types/pre-counseling'

/**
 * 事前カウンセリング LIFF ページ
 *
 * 責務:
 * - LIFF SDK 初期化、LINE ログイン、ユーザー情報取得
 * - URL クエリから token 取得
 * - アンケートフォーム表示 + 送信
 * - POST /api/pre-counseling/{token}/submit への連携
 */

const CONCERN_LABELS: Record<ConcernType, string> = {
  dryness: '乾燥',
  frizz: '広がり・うねり',
  split_ends: '枝毛・切れ毛',
  color_fade: '色落ち',
  thinning: '細毛・ボリューム',
  gray: '白髪',
  other: 'その他',
}

const MOOD_LABELS: Record<MoodType, string> = {
  excited: 'ワクワク',
  relaxed: 'リラックス',
  normal: '普通',
  anxious: '少し不安',
}

const ALLERGY_LABELS: Record<AllergyType, string> = {
  hair_color: 'ヘアカラー成分',
  fragrance: '香り',
  detergent: '洗剤',
  none: 'なし',
  other: 'その他',
}

const MAX_TEXT_LENGTH = 200

export default function PreCounselingPage() {
  const [userId, setUserId] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [token, setToken] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [answers, setAnswers] = useState<PreCounselingAnswersHint>({
    concerns: [],
    mood: undefined,
    desired_look: '',
    allergies: [],
    stylist_request: '',
  })

  useEffect(() => {
    const initializeLiff = async () => {
      try {
        const liffId = process.env.NEXT_PUBLIC_LIFF_ID_PRE_COUNSELING

        if (!liffId) {
          setError('LIFF configuration missing')
          setLoading(false)
          return
        }

        await liff.init({ liffId })

        if (!liff.isLoggedIn()) {
          liff.login()
          return
        }

        const profile = await liff.getProfile()

        if (profile) {
          setUserId(profile.userId)
          setDisplayName(profile.displayName)
        }

        const tokenParam = new URLSearchParams(window.location.search).get('token')
        if (tokenParam) {
          setToken(tokenParam)
        }

        setLoading(false)
      } catch (err) {
        console.error('LIFF initialization error:', err)
        setError('LIFF の初期化に失敗しました')
        setLoading(false)
      }
    }

    initializeLiff()
  }, [])

  const toggleConcern = (value: ConcernType) => {
    setAnswers((prev) => {
      const current = prev.concerns || []
      return {
        ...prev,
        concerns: current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value],
      }
    })
  }

  const toggleAllergy = (value: AllergyType) => {
    setAnswers((prev) => {
      const current = prev.allergies || []
      return {
        ...prev,
        allergies: current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value],
      }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) {
      setError('トークンが見つかりません。リンクをご確認ください。')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch(`/api/pre-counseling/${token}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers,
          line_user_id: userId,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.message || '送信に失敗しました')
        return
      }

      setSubmitted(true)
    } catch (err) {
      console.error('Submit error:', err)
      setError('ネットワークエラーが発生しました')
    } finally {
      setSubmitting(false)
    }
  }

  const containerStyle: React.CSSProperties = {
    minHeight: '100vh',
    background: 'var(--bg-main)',
    color: 'var(--text-primary)',
    padding: '24px 16px',
    fontFamily: 'var(--font-noto-sans-jp), system-ui, sans-serif',
  }

  const cardStyle: React.CSSProperties = {
    maxWidth: '560px',
    margin: '0 auto',
    background: 'var(--bg-card)',
    border: '1px solid var(--sr-border)',
    borderRadius: '16px',
    padding: '24px 20px',
    boxShadow: 'var(--shadow-sm)',
  }

  const sectionStyle: React.CSSProperties = {
    marginBottom: '28px',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '15px',
    fontWeight: 600,
    color: 'var(--text-primary)',
    marginBottom: '12px',
  }

  const optionRowStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 12px',
    marginBottom: '6px',
    border: '1px solid var(--sr-border)',
    borderRadius: '10px',
    cursor: 'pointer',
    background: 'var(--bg-main)',
    fontSize: '14px',
  }

  const textareaStyle: React.CSSProperties = {
    width: '100%',
    minHeight: '96px',
    padding: '12px',
    border: '1px solid var(--sr-border)',
    borderRadius: '10px',
    fontSize: '14px',
    fontFamily: 'inherit',
    color: 'var(--text-primary)',
    background: 'var(--bg-main)',
    resize: 'vertical',
    boxSizing: 'border-box',
  }

  const buttonStyle: React.CSSProperties = {
    width: '100%',
    padding: '14px',
    background: submitting ? 'var(--text-soft)' : 'var(--accent-gold)',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '10px',
    fontSize: '16px',
    fontWeight: 600,
    cursor: submitting ? 'not-allowed' : 'pointer',
    marginTop: '8px',
  }

  const counterStyle: React.CSSProperties = {
    fontSize: '12px',
    color: 'var(--text-soft)',
    textAlign: 'right',
    marginTop: '4px',
  }

  if (loading) {
    return (
      <div style={containerStyle}>
        <div style={{ ...cardStyle, textAlign: 'center', padding: '48px 20px' }}>
          <p style={{ color: 'var(--text-secondary)' }}>読み込み中...</p>
        </div>
      </div>
    )
  }

  if (error && !submitting) {
    return (
      <div style={containerStyle}>
        <div style={{ ...cardStyle, textAlign: 'center' }}>
          <h2 style={{ fontSize: '18px', marginBottom: '12px', color: 'var(--error)' }}>
            お知らせ
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>{error}</p>
        </div>
      </div>
    )
  }

  if (submitted) {
    return (
      <div style={containerStyle}>
        <div style={{ ...cardStyle, textAlign: 'center', padding: '48px 20px' }}>
          <h2 style={{ fontSize: '20px', marginBottom: '16px', color: 'var(--accent-gold)' }}>
            ご回答ありがとうございます
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.7 }}>
            当日、お客さまに合わせたご提案をお届けできるよう準備いたします。
            <br />
            ご来店をお待ちしております。
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        <header style={{ marginBottom: '24px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0 }}>事前カウンセリング</h1>
          {displayName && (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px' }}>
              {displayName} さま
            </p>
          )}
        </header>

        <form onSubmit={handleSubmit}>
          {/* Q1: 髪のお悩み */}
          <div style={sectionStyle}>
            <label style={labelStyle}>Q1. 髪のお悩みを教えてください（複数選択可）</label>
            {(Object.keys(CONCERN_LABELS) as ConcernType[]).map((key) => {
              const checked = (answers.concerns || []).includes(key)
              return (
                <label
                  key={key}
                  style={{
                    ...optionRowStyle,
                    borderColor: checked ? 'var(--accent-gold)' : 'var(--sr-border)',
                    background: checked ? 'var(--accent-light-beige)' : 'var(--bg-main)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleConcern(key)}
                    style={{ accentColor: 'var(--accent-gold)' }}
                  />
                  <span>{CONCERN_LABELS[key]}</span>
                </label>
              )
            })}
          </div>

          {/* Q2: 気分 */}
          <div style={sectionStyle}>
            <label style={labelStyle}>Q2. 本日のお気持ちは？</label>
            {(Object.keys(MOOD_LABELS) as MoodType[]).map((key) => {
              const checked = answers.mood === key
              return (
                <label
                  key={key}
                  style={{
                    ...optionRowStyle,
                    borderColor: checked ? 'var(--accent-gold)' : 'var(--sr-border)',
                    background: checked ? 'var(--accent-light-beige)' : 'var(--bg-main)',
                  }}
                >
                  <input
                    type="radio"
                    name="mood"
                    value={key}
                    checked={checked}
                    onChange={() => setAnswers((prev) => ({ ...prev, mood: key }))}
                    style={{ accentColor: 'var(--accent-gold)' }}
                  />
                  <span>{MOOD_LABELS[key]}</span>
                </label>
              )
            })}
          </div>

          {/* Q3: 仕上がりイメージ */}
          <div style={sectionStyle}>
            <label style={labelStyle}>Q3. 仕上がりのイメージをお聞かせください</label>
            <textarea
              value={answers.desired_look || ''}
              onChange={(e) =>
                setAnswers((prev) => ({
                  ...prev,
                  desired_look: e.target.value.slice(0, MAX_TEXT_LENGTH),
                }))
              }
              maxLength={MAX_TEXT_LENGTH}
              placeholder="例: ナチュラルな暗めブラウンで、少しレイヤーを入れたい"
              style={textareaStyle}
            />
            <div style={counterStyle}>
              {(answers.desired_look || '').length} / {MAX_TEXT_LENGTH}
            </div>
          </div>

          {/* Q4: アレルギー */}
          <div style={sectionStyle}>
            <label style={labelStyle}>Q4. アレルギー・苦手なもの（複数選択可）</label>
            {(Object.keys(ALLERGY_LABELS) as AllergyType[]).map((key) => {
              const checked = (answers.allergies || []).includes(key)
              return (
                <label
                  key={key}
                  style={{
                    ...optionRowStyle,
                    borderColor: checked ? 'var(--accent-gold)' : 'var(--sr-border)',
                    background: checked ? 'var(--accent-light-beige)' : 'var(--bg-main)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAllergy(key)}
                    style={{ accentColor: 'var(--accent-gold)' }}
                  />
                  <span>{ALLERGY_LABELS[key]}</span>
                </label>
              )
            })}
          </div>

          {/* Q5: 美容師への要望 */}
          <div style={sectionStyle}>
            <label style={labelStyle}>Q5. 美容師への要望があればお聞かせください</label>
            <textarea
              value={answers.stylist_request || ''}
              onChange={(e) =>
                setAnswers((prev) => ({
                  ...prev,
                  stylist_request: e.target.value.slice(0, MAX_TEXT_LENGTH),
                }))
              }
              maxLength={MAX_TEXT_LENGTH}
              placeholder="例: ゆっくり過ごしたいので、会話は少なめがうれしいです"
              style={textareaStyle}
            />
            <div style={counterStyle}>
              {(answers.stylist_request || '').length} / {MAX_TEXT_LENGTH}
            </div>
          </div>

          <button type="submit" disabled={submitting} style={buttonStyle}>
            {submitting ? '送信中...' : '送信する'}
          </button>

          {error && (
            <p
              style={{
                marginTop: '12px',
                color: 'var(--error)',
                fontSize: '13px',
                textAlign: 'center',
              }}
            >
              {error}
            </p>
          )}
        </form>
      </div>
    </div>
  )
}
