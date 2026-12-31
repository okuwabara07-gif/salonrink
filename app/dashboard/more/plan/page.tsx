'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { PLANS as CANON } from '@/lib/plans'

interface Subscription {
  stripe_subscription_id: string
  status: string
  current_period_end: string
  cancel_at_period_end: boolean
}

// 新しく申し込めるのは「まるごと」だけ。旧プランは契約中の表示にのみ使う
const SELLABLE = CANON.PRO
const PLANS = [CANON.FREELANCE, CANON.STANDARD, CANON.PRO].map(p => ({ id: p.stripeId, name: p.displayName, price: p.price }))

const FREE_PLAN = { id: CANON.FREE.stripeId, name: CANON.FREE.displayName, price: CANON.FREE.price }

export default function PlanPage() {
  const router = useRouter()
  const [currentPlan, setCurrentPlan] = useState<string>('free')
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    async function loadData() {
      const supabase = await createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return


      // サロン情報取得
      const { data: salon } = await supabase
        .from('salons')
        .select('id, plan')
        .eq('owner_user_id', user.id)
        .maybeSingle()

      if (!salon) {
        setLoading(false)
        return
      }

      setCurrentPlan(salon.plan || 'free')

      // サブスクリプション情報取得
      const { data: subData } = await supabase
        .from('subscriptions')
        .select('stripe_subscription_id, status, current_period_end, cancel_at_period_end')
        .eq('user_id', user.id)
        .maybeSingle()

      if (subData) {
        setSubscription(subData as Subscription)
      }

      setLoading(false)
    }

    loadData()
  }, [])

  const handleApply = async () => {
    setUpdating(true)
    try {
      const response = await fetch('/api/checkout', { method: 'POST' })
      const data = await response.json()
      if (data.url) {
        window.location.href = data.url
        return
      }
      setMessage({ ok: false, text: data.error || '申し込み画面を開けませんでした' })
    } catch {
      setMessage({ ok: false, text: 'エラーが発生しました' })
    }
    setUpdating(false)
  }

  const handleOpenPortal = async () => {
    try {
      const response = await fetch('/api/customer-portal', {
        method: 'POST',
      })

      const data = await response.json()

      if (response.status === 404) {
        setMessage({ ok: false, text: 'サブスクリプション情報が見つかりません。プランを契約してください。' })
        return
      }

      if (data.url) {
        window.location.href = data.url
      }
    } catch (error) {
      setMessage({ ok: false, text: 'Portalを開けませんでした' })
    }
  }

  const handleReactivateClick = async () => {
    setUpdating(true)
    try {
      const response = await fetch('/api/subscription/reactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      const data = await response.json()

      if (!response.ok) {
        setMessage({ ok: false, text: data.error || 'サブスクリプションの再開に失敗しました' })
      } else {
        setMessage({ ok: true, text: 'サブスクリプションを再開しました' })
        setSubscription(sub => sub ? { ...sub, cancel_at_period_end: false } : null)
      }
    } catch (error) {
      setMessage({ ok: false, text: 'エラーが発生しました' })
    } finally {
      setUpdating(false)
    }
  }

  const currentPlanData = currentPlan === 'free' ? FREE_PLAN : PLANS.find(p => p.id === currentPlan)

  if (loading) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <p style={{ color: '#888' }}>読み込み中...</p>
      </div>
    )
  }

  return (
    <main style={{ padding: '40px', maxWidth: 1000, margin: '0 auto' }}>
      <h1 style={{ fontSize: 28, fontWeight: 400, letterSpacing: 4, color: '#1A1018', marginBottom: 32 }}>
        プラン管理
      </h1>

      {message && (
        <div style={{
          background: message.ok ? '#E8F5E9' : '#FFEBEE',
          borderRadius: 12,
          padding: 16,
          marginBottom: 24,
          color: message.ok ? '#2E7D32' : '#C62828',
          fontSize: 13,
        }}>
          {message.text}
        </div>
      )}

      {/* セクション1：現在のプラン */}
      <div style={{
        background: '#fff',
        borderRadius: 16,
        padding: 32,
        boxShadow: '0 2px 20px rgba(0,0,0,0.06)',
        marginBottom: 24,
      }}>
        <h2 style={{ fontSize: 18, fontWeight: 500, color: '#1A1018', marginBottom: 24 }}>
          現在のプラン
        </h2>

        {currentPlanData && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              <p style={{ fontSize: 11, fontWeight: 500, color: '#888', textTransform: 'uppercase', letterSpacing: 1, margin: '0 0 8px 0' }}>
                プラン名
              </p>
              <p style={{ fontSize: 20, fontWeight: 500, color: '#1A1018', margin: 0 }}>
                {currentPlanData.name}
              </p>
            </div>

            <div>
              <p style={{ fontSize: 11, fontWeight: 500, color: '#888', textTransform: 'uppercase', letterSpacing: 1, margin: '0 0 8px 0' }}>
                月額料金
              </p>
              <p style={{ fontSize: 24, fontWeight: 500, color: '#1A1018', margin: 0 }}>
                ¥{currentPlanData.price.toLocaleString()}
                <span style={{ fontSize: 12, fontWeight: 400, color: '#888' }}>/月</span>
              </p>
            </div>

            {subscription && currentPlan !== 'free' && (
              <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid #E0D8D0' }}>
                {subscription.cancel_at_period_end ? (
                  <>
                    <div style={{
                      background: '#FFF3CD',
                      borderRadius: 12,
                      padding: 16,
                      marginBottom: 16,
                      borderLeft: '4px solid #FFC107',
                    }}>
                      <p style={{ fontSize: 13, fontWeight: 500, color: '#856404', margin: 0, marginBottom: 4 }}>
                        解約予定
                      </p>
                      <p style={{ fontSize: 12, color: '#856404', margin: 0 }}>
                        {new Date(subscription.current_period_end).toLocaleDateString('ja-JP')} をもってサービスを終了します
                      </p>
                    </div>

                    <button
                      onClick={handleReactivateClick}
                      disabled={updating}
                      style={{
                        width: '100%',
                        padding: '12px',
                        borderRadius: 10,
                        border: 'none',
                        background: updating ? '#E0D8D0' : '#2E7D32',
                        color: updating ? '#999' : '#fff',
                        fontSize: 14,
                        fontWeight: 500,
                        cursor: updating ? 'not-allowed' : 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {updating ? '処理中...' : 'サブスクリプションを再開'}
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => router.push('/dashboard/more/plan/cancel')}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 10,
                      border: '1px solid #A32D2D',
                      background: 'transparent',
                      color: '#A32D2D',
                      fontSize: 14,
                      fontWeight: 500,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#A32D2D'
                      e.currentTarget.style.color = '#fff'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent'
                      e.currentTarget.style.color = '#A32D2D'
                    }}
                  >
                    プランを解約する
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* セクション2：まるごとの申し込み */}
      {currentPlan === 'free' && (
        <div style={{
          background: '#fff',
          borderRadius: 16,
          padding: 32,
          boxShadow: '0 2px 20px rgba(0,0,0,0.06)',
          marginBottom: 24,
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 500, color: '#1A1018', margin: '0 0 8px 0' }}>
            {SELLABLE.displayName}　月{SELLABLE.price.toLocaleString()}円（税込）
          </h2>
          <p style={{ fontSize: 13, color: '#666', lineHeight: 1.8, margin: '0 0 20px 0' }}>
            {SELLABLE.description}。申込日に初回分を決済し、以後毎月自動で更新します。いつでも解約できます。
          </p>
          <button
            onClick={handleApply}
            disabled={updating}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: 10,
              border: 'none',
              background: updating ? '#E0D8D0' : '#1A1018',
              color: updating ? '#999' : '#FAF6EE',
              fontSize: 14,
              fontWeight: 500,
              cursor: updating ? 'not-allowed' : 'pointer',
            }}
          >
            {updating ? '処理中...' : '申し込む'}
          </button>
        </div>
      )}

      {/* セクション3：月額合計 */}
      {currentPlanData && (
        <div style={{
          background: '#fff',
          borderRadius: 16,
          padding: 32,
          boxShadow: '0 2px 20px rgba(0,0,0,0.06)',
          marginBottom: 24,
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 500, color: '#1A1018', marginBottom: 24 }}>
            月額合計
          </h2>

          <div style={{ borderTop: '2px solid #E0D8D0', paddingTop: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 600, color: '#1A1018' }}>
              <span>合計</span>
              <span>¥{currentPlanData.price.toLocaleString()}<span style={{ fontSize: 12, fontWeight: 400, color: '#888', marginLeft: 4 }}>/月</span></span>
            </div>
          </div>
        </div>
      )}

      {/* セクション4：支払い情報 */}
      <div style={{
        background: '#fff',
        borderRadius: 16,
        padding: 32,
        boxShadow: '0 2px 20px rgba(0,0,0,0.06)',
      }}>
        <h2 style={{ fontSize: 18, fontWeight: 500, color: '#1A1018', marginBottom: 24 }}>
          支払い情報
        </h2>

        <p style={{ fontSize: 13, color: '#888', marginBottom: 20 }}>
          支払い方法やサブスクリプション情報は Stripe Customer Portal で管理できます。
        </p>

        <button
          onClick={handleOpenPortal}
          style={{
            padding: '14px 24px',
            borderRadius: 10,
            border: '1px solid #B8966A',
            background: 'transparent',
            color: '#B8966A',
            fontSize: 14,
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#B8966A'
            e.currentTarget.style.color = '#FAF6EE'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent'
            e.currentTarget.style.color = '#B8966A'
          }}
        >
          Customer Portal を開く →
        </button>
      </div>
    </main>
  )
}
