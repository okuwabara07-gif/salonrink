'use client'

import { useMemo, useState } from 'react'
import liff from '@line/liff'
import LiffTabBar from '../../_components/LiffTabBar'
import PassNavLink from '../../_components/PassNavLink'
import VisitBudgetPicker from '../../_components/VisitBudgetPicker'
import { useMycarte } from '../../_lib/useMycarte'
import { photoKindLabel, shortDate } from '../../_lib/format'
import { SR_FUNCTIONS_BASE } from '../../_lib/mycarteTypes'
import { lineToken } from '../../_lib/lineToken'

type KarteStep = 1 | 2 | 3 | 4 | 'complete'

const CONCERNS = [
  '広がりやすい',
  'うねり・くせ',
  'パサつき・乾燥',
  'ぺたんこ',
  '頭皮のかゆみ',
  'ニオイ',
  '白髪が増えた',
]

const MENUS = [
  'カット',
  'カラー',
  '白髪ぼかし',
  'パーマ',
  'トリートメント',
  'スカルプケア',
  'ヘッドスパ',
  'その他',
]

export default function KartePage() {
  const [step, setStep] = useState<KarteStep>(1)
  const { data: carte, profile } = useMycarte()
  const [selectedConcerns, setSelectedConcerns] = useState<Set<string>>(new Set())
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  const photos = useMemo(() => (carte?.photos ?? []).slice(0, 3), [carte])
  const inspirations = useMemo(() => (carte?.inspirations ?? []).slice(0, 3), [carte])
  const pickedPhotos = useMemo(
    () => photos.filter((p) => selectedImages.has(p.id)),
    [photos, selectedImages],
  )

  const handleImageToggle = (id: string) => {
    const next = new Set(selectedImages)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedImages(next)
  }
  const [selectedAvoid, setSelectedAvoid] = useState<Set<string>>(new Set())
  const [selectedMenus, setSelectedMenus] = useState<Set<string>>(new Set())
  const [selectedPurpose, setSelectedPurpose] = useState<string>('')
  const [imagePoint, setImagePoint] = useState('')
  const [note, setNote] = useState('')

  /** 送信本文。プレビューと共有メッセージで同一の文字列を使う。 */
  const summaryLines = [
    selectedMenus.size > 0 ? `【希望】 ${[...selectedMenus].join('、')}` : null,
    selectedPurpose ? `【イメージ】 ${selectedPurpose}` : null,
    imagePoint.trim() ? `【イメージのポイント】 ${imagePoint.trim()}` : null,
    selectedConcerns.size > 0 ? `【悩み】 ${[...selectedConcerns].join('、')}` : null,
    selectedAvoid.size > 0 ? `【避けたいこと】 ${[...selectedAvoid].join('、')}` : null,
    note.trim() ? `【伝えておきたいこと】 ${note.trim()}` : null,
  ].filter(Boolean) as string[]

  /**
   * 送信＝(1) karte_records に記録を残す (2) LINEの共有ピッカーで本文を送る。
   * save-record の deployed 版に karte_sent は存在しないため record_create を使う。
   */
  const handleSend = async () => {
    if (!profile?.userId) {
      setSendError('LINEから開くと送信できます。')
      return
    }
    if (summaryLines.length === 0) {
      setSendError('希望・悩みのいずれかを選んでください。')
      return
    }
    setSending(true)
    setSendError(null)
    try {
      const res = await fetch(`${SR_FUNCTIONS_BASE}/save-record`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          line_access_token: lineToken(), line_user_id: profile.userId,
          action: 'record_create',
          kind: 'record',
          body: summaryLines.join('\n'),
          tags: [...selectedConcerns].slice(0, 6),
          photo_path: pickedPhotos[0]?.storage_path ?? null,
        }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.ok) throw new Error(j?.error ?? `save-record ${res.status}`)

      if (liff.isApiAvailable('shareTargetPicker')) {
        await liff
          .shareTargetPicker([{ type: 'text', text: summaryLines.join('\n') }])
          .catch(() => null)
      }
      setStep('complete')
    } catch (e) {
      setSendError(e instanceof Error ? e.message : '送信できませんでした。')
    } finally {
      setSending(false)
    }
  }

  const handleConcernToggle = (concern: string) => {
    const newSet = new Set(selectedConcerns)
    if (newSet.has(concern)) {
      newSet.delete(concern)
    } else {
      newSet.add(concern)
    }
    setSelectedConcerns(newSet)
  }

  const handleAvoidToggle = (avoid: string) => {
    const newSet = new Set(selectedAvoid)
    if (newSet.has(avoid)) {
      newSet.delete(avoid)
    } else {
      newSet.add(avoid)
    }
    setSelectedAvoid(newSet)
  }

  const handleMenuToggle = (menu: string) => {
    const newSet = new Set(selectedMenus)
    if (newSet.has(menu)) {
      newSet.delete(menu)
    } else {
      newSet.add(menu)
    }
    setSelectedMenus(newSet)
  }

  const progressFilled = step === 'complete' ? 4 : (step as number)

  return (
    <div className="flex flex-col min-h-screen" style={{ backgroundColor: step === 'complete' ? '#F3EEE5' : '#FBF7F1' }}>
      {/* Header */}
      {step !== 'complete' && (
        <div style={{ padding: '14px 18px 12px', borderBottom: '1px solid #EDE4D8' }} className="flex flex-col gap-[10px]">
          <div className="flex justify-between items-baseline">
            <h1 className="font-serif text-[17px] font-medium" style={{ color: '#3D342C' }}>
              {step === 1 && 'いまの髪'}
              {step === 2 && 'なりたいイメージ'}
              {step === 3 && '希望と目的'}
              {step === 4 && '確認して送信'}
            </h1>
            <span className="text-[14px]" style={{ color: '#8B8178' }}>
              {step} / 4
            </span>
          </div>
          {/* Progress Bar */}
          <div className="flex gap-[5px]">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex-1 h-1 rounded-full"
                style={{
                  backgroundColor: i <= progressFilled ? '#A9855C' : '#EDE4D8',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col" style={{ padding: '16px 18px 20px' }}>
        {step === 1 && (
          <div className="flex flex-col gap-[14px]">
            {/* Photos Card */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <div className="flex justify-between items-baseline">
                <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                  今の状態の写真
                </h2>
                <span className="text-[14px]" style={{ color: '#8B8178' }}>
                  きろくから{photos.length}枚
                </span>
              </div>
              {photos.length > 0 ? (
                <div className="flex gap-[7px]">
                  {photos.map((p) => {
                    const picked = selectedImages.has(p.id)
                    return (
                      <button
                        key={p.id}
                        onClick={() => handleImageToggle(p.id)}
                        className="flex-1 flex flex-col gap-[5px] items-center"
                      >
                        <div
                          className="w-full h-20 rounded-[12px] overflow-hidden"
                          style={{
                            backgroundColor: '#EFE8DA',
                            boxShadow: picked ? '0 0 0 2px #A98D4B' : 'none',
                          }}
                        >
                          {p.signed_url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.signed_url}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <span className="text-[14px]" style={{ color: '#8B8178' }}>
                          {photoKindLabel(p.kind)} {shortDate(p.created_at)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span className="text-[14px] leading-[1.7]" style={{ color: '#8B8178' }}>
                  写真はまだありません。写真で髪の診断をすると、ここから選べます。
                </span>
              )}
              <span className="text-[14px] leading-[1.7]" style={{ color: '#8B8178' }}>
                自然光・髪をおろした状態がいちばん伝わります
              </span>
            </div>

            {/* Concerns Card */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                気になる悩み（複数選択）
              </h2>
              <div className="flex flex-wrap gap-[7px] text-[16px]">
                {CONCERNS.map((concern) => (
                  <button
                    key={concern}
                    onClick={() => handleConcernToggle(concern)}
                    className="border rounded-full px-[14px] py-[8px] font-medium transition"
                    style={{
                      borderColor: selectedConcerns.has(concern) ? '#A9855C' : '#EDE4D8',
                      backgroundColor: selectedConcerns.has(concern) ? '#EFE8DA' : 'transparent',
                      color: selectedConcerns.has(concern) ? '#8A6A44' : '#3D342C',
                    }}
                  >
                    {concern}
                  </button>
                ))}
              </div>
            </div>

          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-[14px]">
            {/* Image Point */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                イメージのポイント
              </h2>
              <textarea
                className="w-full border rounded-[12px] p-[12px] text-[16px] resize-none"
                style={{ borderColor: '#EDE4D8', color: '#3D342C', minHeight: '100px' }}
                value={imagePoint}
                maxLength={300}
                onChange={(e) => setImagePoint(e.target.value)}
                placeholder="例：ツヤ感重視で…"
              />
            </div>

            {/* Avoid Card */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                絶対に避けたいこと（複数選択）
              </h2>
              <div className="flex flex-wrap gap-[7px] text-[16px]">
                {['ショート', 'カラー', 'パーマ'].map((option) => (
                  <button
                    key={option}
                    onClick={() => handleAvoidToggle(option)}
                    className="border rounded-full px-[14px] py-[8px] font-medium transition"
                    style={{
                      borderColor: selectedAvoid.has(option) ? '#DDB5A8' : '#EDE4D8',
                      backgroundColor: selectedAvoid.has(option) ? '#FBF1ED' : 'transparent',
                      color: selectedAvoid.has(option) ? '#A8705C' : '#3D342C',
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-[14px]">
            {/* Menus */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                希望メニュー（複数選択）
              </h2>
              <div className="flex flex-wrap gap-[7px] text-[16px]">
                {MENUS.map((menu) => (
                  <button
                    key={menu}
                    onClick={() => handleMenuToggle(menu)}
                    className="border rounded-full px-[14px] py-[8px] font-medium transition"
                    style={{
                      borderColor: selectedMenus.has(menu) ? '#A9855C' : '#EDE4D8',
                      backgroundColor: selectedMenus.has(menu) ? '#A9855C' : 'transparent',
                      color: selectedMenus.has(menu) ? '#fff' : '#3D342C',
                    }}
                  >
                    {menu}
                  </button>
                ))}
              </div>
            </div>

            {/* Purpose */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                来店の目的
              </h2>
              {['髪の状態に合わせてほしい', '写真のイメージを実現したい', 'その他'].map((purpose) => (
                <label
                  key={purpose}
                  className="flex items-center p-[12px] rounded-[12px] cursor-pointer"
                  style={{
                    backgroundColor: selectedPurpose === purpose ? '#F1E7DA' : 'transparent',
                  }}
                >
                  <input
                    type="radio"
                    name="purpose"
                    value={purpose}
                    checked={selectedPurpose === purpose}
                    onChange={(e) => setSelectedPurpose(e.target.value)}
                    className="mr-3"
                  />
                  <span className="text-[16px]" style={{ color: '#3D342C' }}>
                    {purpose}
                  </span>
                </label>
              ))}
            </div>

            {/* 予算の目安・滞在できる時間（06改・項目19） */}
            {profile?.userId && (
              <VisitBudgetPicker
                lineUserId={profile.userId}
                initialBudget={(carte as { profile?: { visit_budget?: string | null } } | null)?.profile?.visit_budget ?? null}
                initialStayLimit={(carte as { profile?: { stay_limit?: string | null } } | null)?.profile?.stay_limit ?? null}
              />
            )}

            {/* Free Text */}
            <div
              className="bg-white rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ boxShadow: '0 1px 0 #EDE4D8' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                伝えておきたいこと
              </h2>
              <textarea
                className="w-full border rounded-[12px] p-[12px] text-[16px] resize-none"
                style={{ borderColor: '#EDE4D8', color: '#3D342C', minHeight: '100px' }}
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例：アレルギーや施術不可の内容…"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-[14px]">
            {/* Send Preview */}
            <div
              className="rounded-[18px] p-[17px] flex flex-col gap-[12px]"
              style={{ backgroundColor: '#F1E7DA' }}
            >
              <h2 className="font-serif text-[18px] font-medium" style={{ color: '#3D342C' }}>
                お店に伝える内容
              </h2>
              {(pickedPhotos.length > 0 || inspirations.length > 0) && (
                <div className="flex gap-[7px] text-[14px]">
                  {[...pickedPhotos, ...inspirations].slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      className="flex-1 aspect-video rounded-[12px] overflow-hidden"
                      style={{ backgroundColor: '#EFE8DA' }}
                    >
                      {p.signed_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.signed_url} alt="" className="w-full h-full object-cover" />
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-col gap-[8px] text-[16px] leading-[1.7]" style={{ color: '#3D342C' }}>
                {summaryLines.length > 0 ? (
                  summaryLines.map((line) => <div key={line}>{line}</div>)
                ) : (
                  <div>まだ何も選ばれていません。「戻る」から選んでください。</div>
                )}
              </div>
            </div>

          </div>
        )}

        {step === 'complete' && (
          <div className="flex flex-col items-center gap-[22px]" style={{ padding: '40px 22px 24px' }}>
            {/* Success Circle */}
            <div className="flex flex-col items-center gap-[22px]">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center"
                style={{ backgroundColor: '#EFE8DA' }}
              >
                <span className="text-[26px]" style={{ color: '#A98D4B' }}>
                  ✓
                </span>
              </div>
              <div className="flex flex-col items-center gap-[12px]">
                <h2 className="font-serif text-[23px] leading-[1.5] text-center" style={{ color: '#2E2A24' }}>
                  ご希望を保存しました
                </h2>
                <p className="text-[16px] leading-[1.9] text-center" style={{ color: '#5F584E' }}>
                  マイカルテに残りました。LINEで相手を選んで送った場合は、その相手にも届いています。
                </p>
              </div>
            </div>

            <PassNavLink
              href="/liff/karte"
              style={{ width: '100%', minHeight: '52px', borderRadius: '99px', background: '#1B1815', color: '#fff', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              マイカルテに戻る
            </PassNavLink>
          </div>
        )}
      </div>

      {/* Footer Actions (Step navigation) */}
      {step !== 'complete' && (
        <div
          className="flex gap-[12px] mt-[20px]"
          style={{ padding: '16px 18px 20px', backgroundColor: '#fff' }}
        >
          {step > 1 && (
            <button
              onClick={() => setStep((step as number) - 1 as KarteStep)}
              className="w-[88px] border rounded-[14px] py-[14px] text-[16px] font-bold"
              style={{ borderColor: '#EDE4D8', color: '#3D342C' }}
            >
              戻る
            </button>
          )}
          <div className="flex-1 flex flex-col gap-[6px]">
            <button
              disabled={sending}
              onClick={() => {
                if (step === 1) setStep(2)
                else if (step === 2) setStep(3)
                else if (step === 3) setStep(4)
                else if (step === 4) void handleSend()
              }}
              className="rounded-[14px] py-[14px] text-[16px] font-bold text-white"
              style={{ backgroundColor: '#A9855C', opacity: sending ? 0.6 : 1 }}
            >
              {step === 4
                ? sending
                  ? '送信中…'
                  : 'LINEで送る'
                : step === 3
                  ? '確認へ'
                  : '次へ'}
            </button>
            {sendError && (
              <span className="text-[14px] text-center" style={{ color: '#A8705C' }}>
                {sendError}
              </span>
            )}
          </div>
        </div>
      )}

      {step === 'complete' && <LiffTabBar active="karte" />}
    </div>
  )
}
