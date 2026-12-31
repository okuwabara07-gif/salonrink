'use client'

import { useState } from 'react'
import LiffTabBar from '../_components/LiffTabBar'
import { useMycarte } from '../_lib/useMycarte'
import {
  daysBetween,
  expiryLabel,
  isToday,
  photoKindLabel,
  recordDate,
  recordKindLabel,
  shortDate,
} from '../_lib/format'
import { SR_FUNCTIONS_BASE } from '../_lib/mycarteTypes'
import type { MycartePhoto, MycarteRecord } from '../_lib/mycarteTypes'
import { lineToken } from '../_lib/lineToken'

type TabKey = 'photo' | 'record'

const PLACEHOLDER_BG = '#EFE8DA'

export default function RecordsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('photo')
  const { status, data, profile, message, reload } = useMycarte()
  const [replyText, setReplyText] = useState('')
  const [replyName, setReplyName] = useState('')
  const [replySaving, setReplySaving] = useState(false)
  const [replyError, setReplyError] = useState<string | null>(null)

  /**
   * 美容師の返信を貼り付けて記録する。
   * 美容師個人のLINEは Messaging API で取得できないため、
   * save-record の stylist_reply_create がこのループを閉じる唯一の経路。
   */
  const handleReplySave = async () => {
    if (!profile?.userId) {
      setReplyError('LINEから開くと保存できます。')
      return
    }
    const comment = replyText.trim()
    if (!comment) {
      setReplyError('返信の内容を貼り付けてください。')
      return
    }
    setReplySaving(true)
    setReplyError(null)
    try {
      const res = await fetch(`${SR_FUNCTIONS_BASE}/save-record`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          line_access_token: lineToken(), line_user_id: profile.userId,
          action: 'stylist_reply_create',
          comment,
          stylist_name: replyName.trim() || undefined,
        }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.ok) throw new Error(j?.error ?? `save-record ${res.status}`)
      setReplyText('')
      setReplyName('')
      reload()
    } catch (e) {
      setReplyError(e instanceof Error ? e.message : '保存できませんでした。')
    } finally {
      setReplySaving(false)
    }
  }

  const photos = data?.photos ?? []
  const records = data?.records ?? []

  const loading = status === 'loading'

  return (
    <div className="flex flex-col min-h-screen" style={{ backgroundColor: '#F3EEE5' }}>
      {/* Header */}
      <div className="border-b" style={{ borderColor: '#E5DDCF', padding: '12px 18px 14px' }}>
        <h1 className="font-serif text-[20px] font-medium" style={{ color: '#2E2A24' }}>
          きろく
        </h1>
      </div>

      <div className="flex-1 flex flex-col gap-[14px]" style={{ padding: '16px 18px 20px' }}>
        <div className="flex border-b" role="tablist" style={{ borderColor: '#E5DDCF' }}>
          {(['photo', 'record'] as const).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className="flex-1 text-[16px] font-bold"
              style={{
                minHeight: '48px',
                borderBottom: `3px solid ${activeTab === tab ? '#8A6B2E' : 'transparent'}`,
                color: activeTab === tab ? '#8A6B2E' : '#6F675B',
              }}
            >
              {tab === 'photo' ? '写真' : '来店と記録'}
            </button>
          ))}
        </div>

        {(loading || status === 'outside') && (
          <EmptyCard text={loading ? '読み込んでいます…' : (message ?? '')} />
        )}

        {status === 'ready' && activeTab === 'photo' && (
          photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-[10px]">
              {photos.map((p) => (
                <PhotoTile key={p.id} photo={p} />
              ))}
            </div>
          ) : (
            <EmptyCard text="写真はまだありません。写真で髪の診断をすると、ここに残ります。" />
          )
        )}

        {status === 'ready' && activeTab === 'record' && (
          <>
            {records.map((r, idx) => (
              <FeedCard key={r.id} record={r} prev={records[idx + 1] ?? null} />
            ))}
            {data?.followup_last?.answer_label && (
              <div className="bg-white rounded-[18px] p-[18px] flex flex-col gap-[6px]" style={{ boxShadow: '0 1px 0 #E5DDCF' }}>
                <span className="text-[14px]" style={{ color: '#5F584E' }}>
                  施術後1週間の感想 {shortDate(data.followup_last.visited_on ?? data.followup_last.answered_at)}
                </span>
                <span className="text-[16px]">{data.followup_last.answer_label}</span>
              </div>
            )}
            {records.length === 0 && <EmptyCard text="記録はまだありません。" />}

            {/* 美容師の返信を貼り付ける（「返る」ループ） */}
            <details
              className="bg-white rounded-[18px] px-[18px] py-[8px]"
              style={{ boxShadow: '0 1px 0 #E5DDCF' }}
            >
              <summary className="font-serif text-[17px] font-medium" style={{ color: '#2E2A24', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                美容師からの返信を残す
                <span aria-hidden style={{ color: '#8A6B2E', fontSize: '22px' }}>＋</span>
              </summary>
              <div className="flex flex-col gap-[12px]">
              <span className="text-[16px] leading-[1.7]" style={{ color: '#5F584E' }}>
                LINEで受け取った返信を貼り付けると、記録に残ります。
              </span>
              <input
                value={replyName}
                onChange={(e) => setReplyName(e.target.value)}
                placeholder="美容師名（任意）"
                className="rounded-[12px] border px-[12px] py-[10px] text-[16px]"
                style={{ borderColor: '#E5DDCF', color: '#2E2A24' }}
              />
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="返信の内容を貼り付け"
                rows={3}
                className="rounded-[12px] border px-[12px] py-[10px] text-[16px] leading-[1.7]"
                style={{ borderColor: '#E5DDCF', color: '#2E2A24' }}
              />
              {replyError && (
                <span className="text-[16px]" style={{ color: '#A8705C' }}>
                  {replyError}
                </span>
              )}
              <button
                disabled={replySaving}
                onClick={() => void handleReplySave()}
                className="rounded-full py-[11px] text-[16px] font-bold text-white"
                style={{ backgroundColor: '#8A7A5F', opacity: replySaving ? 0.6 : 1 }}
              >
                {replySaving ? '保存中…' : '記録に残す'}
              </button>
              <div style={{ height: '6px' }} />
              </div>
            </details>
          </>
        )}
      </div>

      <div style={{ position: 'sticky', bottom: 0 }}>
        <LiffTabBar active="records" />
      </div>
    </div>
  )
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div
      className="bg-white rounded-[18px] text-[16px] leading-[1.8]"
      style={{ boxShadow: '0 1px 0 #E5DDCF', color: '#5F584E', padding: '24px 18px' }}
    >
      {text}
    </div>
  )
}

function PhotoTile({ photo }: { photo: MycartePhoto }) {
  const expiry = expiryLabel(photo.expires_at)
  return (
    <div className="flex flex-col gap-[4px]">
      <div className="aspect-square relative overflow-hidden rounded-[14px]" style={{ backgroundColor: PLACEHOLDER_BG }}>
        {photo.signed_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.signed_url} alt={photoKindLabel(photo.kind)} className="absolute inset-0 w-full h-full object-cover" />
        )}
      </div>
      <span className="text-[14px]" style={{ color: '#5F584E' }}>
        {isToday(photo.created_at) ? '今日' : shortDate(photo.created_at)} {photoKindLabel(photo.kind)}
      </span>
      {expiry && (
        <span className="text-[14px]" style={{ color: '#9A4F3B' }}>
          保存期限 {expiry}
        </span>
      )}
    </div>
  )
}

function FeedCard({ record, prev }: { record: MycarteRecord; prev: MycarteRecord | null }) {
  const gap = daysBetween(recordDate(record), prev ? recordDate(prev) : null)
  return (
    <div className="bg-white rounded-[18px] overflow-hidden" style={{ boxShadow: '0 1px 0 #E5DDCF' }}>
      <div className="p-[18px] flex flex-col gap-[10px]">
        <div className="flex justify-between items-baseline">
          <span className="font-serif text-[18px]">
            {shortDate(recordDate(record))} {recordKindLabel(record.kind)}
          </span>
          {gap != null && (
            <span className="text-[14px]" style={{ color: '#5F584E' }}>
              前回から{gap}日
            </span>
          )}
        </div>
        {record.signed_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={record.signed_url} alt="" className="w-full aspect-square object-cover rounded-[14px]" />
        )}
        {record.tags && record.tags.length > 0 && (
          <span className="text-[14px]" style={{ color: '#8A6B2E' }}>
            {record.tags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')}
          </span>
        )}
        {record.body && <span className="text-[16px] leading-[1.8] whitespace-pre-wrap">{record.body}</span>}
        {record.stylist_comment && (
          <div className="p-[14px] rounded-[14px] flex flex-col gap-[4px]" style={{ backgroundColor: '#F7F3EA' }}>
            <span className="text-[14px]" style={{ color: '#5F584E' }}>
              {record.stylist_name ? `${record.stylist_name}（担当美容師）` : '担当美容師'}
            </span>
            <span className="text-[16px] leading-[1.8] whitespace-pre-wrap">{record.stylist_comment}</span>
          </div>
        )}
      </div>
    </div>
  )
}
