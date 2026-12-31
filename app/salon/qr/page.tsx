import QRCode from 'qrcode'
import type { CSSProperties } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { SalonShell } from '../_components/SalonShell'
import { getOwnerSalon, NO_SALON_MESSAGE } from '../_lib/ownerSalon'
import PrintButton from './PrintButton'

export const metadata = { title: '店頭QRと会員一覧 | SalonRink' }
export const dynamic = 'force-dynamic'

const MINIAPP_URL = 'https://miniapp.line.me/2010387325-N1TlMFzx'
const CHOICE: Record<string, string> = { same: '前回と同じ', brighter: '少し明るくしたい', gray_concern: '白髪が気になる', photo: '写真で伝えたい' }
const card: CSSProperties = { background: '#fff', borderRadius: 22, padding: '20px 22px', border: '1px solid #E3E9F1', boxShadow: '0 4px 14px rgba(40,70,120,.08)' }
const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' })

// 印刷するのはPOPだけ
const PRINT = `
.sr-pop{width:min(100%,420px);aspect-ratio:210/297;box-sizing:border-box;background:#fff;color:#2E2A24;border:1px solid #E5DDCF;border-radius:12px;padding:8% 9%;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center}
@media print{
  @page{size:A4;margin:0}
  body *{visibility:hidden}
  .sr-pop,.sr-pop *{visibility:visible}
  .sr-pop{position:fixed;inset:0;width:210mm;height:297mm;border:none;border-radius:0;font-size:180%}
}`

export default async function SalonQrPage() {
  const salon = await getOwnerSalon()
  if (!salon?.code) return <main style={{ padding: 48, fontSize: 16, color: '#3B4656' }}>{NO_SALON_MESSAGE}</main>

  const qr = await QRCode.toDataURL(`${MINIAPP_URL}/pass?salon=${salon.code}`, { margin: 1, width: 900, errorCorrectionLevel: 'M' })
  // salon.id はログイン中のオーナー本人の店だけ（getOwnerSalon）
  const db = createAdminClient()
  const [links, memos] = await Promise.all([
    db.from('line_customer_links').select('line_user_id, linked_at, customers(name)', { count: 'exact' }).eq('salon_id', salon.id)
      .not('customer_id', 'is', null).order('linked_at', { ascending: false }).limit(200),
    db.from('consult_memos').select('id, line_user_id, choice, memo_text, created_at').eq('salon_id', salon.id)
      .order('created_at', { ascending: false }).limit(20),
  ])
  const failed = links.error || memos.error
  const members = (links.data ?? []).map((l) => ({
    id: l.line_user_id as string,
    at: l.linked_at as string,
    name: (l.customers as unknown as { name: string | null } | null)?.name || 'お名前なし',
  }))
  const nameOf = new Map(members.map((m) => [m.id, m.name]))

  return (
    <SalonShell active="qr" salonName={salon.name}>
      <style>{PRINT}</style>
      <main style={{ padding: '34px 32px 60px', display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1000 }}>
        <header>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>店頭QRと会員一覧</h1>
          <p style={{ margin: '6px 0 0', color: '#4A5565' }}>印刷してレジや鏡の前に置くだけで始められます。お客様はLINEで読み取り、お名前を入れると会員証ができます。</p>
        </header>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 20, alignItems: 'start' }}>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="sr-pop">
              <span style={{ fontSize: '1em' }}>{salon.name}</span>
              <strong style={{ fontSize: '1.9em', lineHeight: 1.45 }}>会員証は、<br />LINEの中へ。</strong>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="会員登録用のQRコード" style={{ width: '62%' }} />
              <span style={{ fontSize: '1.05em', lineHeight: 1.8 }}>LINEで読み取って、お名前を入れるだけ。<br />紙のカードはいりません。</span>
            </div>
            <PrintButton />
          </section>
          <section style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>会員 {links.count ?? 0}人</h2>
            {failed && <p style={{ margin: 0, color: '#A0522D' }}>一覧を読み込めませんでした。時間をおいて開き直してください。</p>}
            {!failed && !members.length && <p style={{ margin: 0, color: '#4A5565' }}>まだ登録はありません。</p>}
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 420, overflowY: 'auto' }}>
              {members.map((m) => (
                <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: '1px solid #EEF2F7' }}>
                  <span>{m.name}</span>
                  <span style={{ color: '#66716A', flex: 'none' }}>{day(m.at)} 登録</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>来店前メモ（新しい順）</h2>
          {!memos.data?.length && <p style={{ margin: 0, color: '#4A5565' }}>まだ届いていません。</p>}
          {(memos.data ?? []).map((m) => (
            <div key={m.id as string} style={{ borderTop: '1px solid #EEF2F7', paddingTop: 10 }}>
              <strong>{nameOf.get(m.line_user_id as string) ?? 'お客様'}</strong>
              <span style={{ color: '#66716A' }}>　{day(m.created_at as string)}</span>
              <p style={{ margin: '4px 0 0', lineHeight: 1.7, overflowWrap: 'anywhere' }}>
                {[CHOICE[m.choice as string], m.memo_text].filter(Boolean).join(' ／ ')}
              </p>
            </div>
          ))}
        </section>
      </main>
    </SalonShell>
  )
}
