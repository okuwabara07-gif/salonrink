'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SalonShell } from '../_components/SalonShell'

type Req = { id: string; name: string; phone4: string; created_at: string }
type Customer = { id: string; name: string | null; phone: string | null; last_visit: string | null }

const card: CSSProperties = { background: '#fff', borderRadius: 22, padding: '20px 22px', border: '1px solid #E3E9F1', boxShadow: '0 4px 14px rgba(40,70,120,.08)', display: 'flex', flexDirection: 'column', gap: 14 }
const primary: CSSProperties = { minHeight: 44, padding: '0 18px', borderRadius: 12, border: 'none', fontSize: 14, fontWeight: 700, color: '#fff', background: '#2F6FC4', cursor: 'pointer' }
const plain: CSSProperties = { ...primary, color: '#3B4656', background: '#EEF3F9' }
const day = (v: string) => new Date(v).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })

export default function RequestList({ salonId, salonName }: { salonId: string; salonName: string }) {
  const [rows, setRows] = useState<Req[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await createClient().from('pass_link_requests').select('id,name,phone4,created_at')
      .eq('salon_id', salonId).eq('status', 'pending').order('created_at')
    if (e) setError('読み込めませんでした。ページを開き直してください。')
    else { setError(''); setRows(data as Req[]) }
  }, [salonId])

  useEffect(() => {
    const t = setTimeout(() => void load(), 0)
    return () => clearTimeout(t)
  }, [load])

  return (
    <SalonShell active="requests" salonName={salonName}>
      <main style={{ padding: '34px 32px 60px', display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
        <header>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>会員証の申し込み</h1>
          <p style={{ margin: '6px 0 0', color: '#4A5565' }}>LINEで登録した名前と電話番号が、名簿と合わなかった方です。ご本人か確かめてからつないでください。</p>
        </header>
        {error && <p role="alert" style={{ margin: 0, color: '#A0522D', fontWeight: 700 }}>{error}</p>}
        {rows?.length === 0 && <p style={{ ...card, margin: 0 }}>確認が必要な申し込みはありません。</p>}
        {rows?.map((r) => <RequestCard key={r.id} req={r} salonId={salonId} onDone={() => void load()} />)}
      </main>
    </SalonShell>
  )
}

function RequestCard({ req, salonId, onDone }: { req: Req; salonId: string; onDone: () => void }) {
  const [word, setWord] = useState(req.name.split(/[\s　]+/)[0])
  const [found, setFound] = useState<Customer[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function search() {
    const q = word.replace(/[%_\\\s　]/g, '')
    if (!q) return
    setBusy(true); setError('')
    const { data, error: e } = await createClient().from('customers').select('id,name,phone,last_visit').eq('salon_id', salonId)
      .ilike('name', `%${q}%`).order('last_visit', { ascending: false, nullsFirst: false }).limit(20)
    if (e) setError('検索できませんでした。')
    else setFound(data as Customer[])
    setBusy(false)
  }

  async function resolve(customer: Customer | null) {
    const ask = customer ? `「${req.name}」様のLINEを、名簿の「${customer.name}」様につなぎます。よろしいですか？` : `「${req.name}」様の申し込みを見送ります。よろしいですか？`
    if (!window.confirm(ask)) return
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc('pass_link_request_resolve', { p_request_id: req.id, p_customer_id: customer?.id ?? null })
    setBusy(false)
    if (e) setError('保存できませんでした。ページを開き直してください。')
    else onDone()
  }

  return (
    <section style={card}>
      <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{req.name} 様</h2>
      <p style={{ margin: 0, color: '#4A5565' }}>電話番号の下4桁 {req.phone4}・申し込み {day(req.created_at)}</p>
      <form style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }} onSubmit={(e) => { e.preventDefault(); void search() }}>
        <input value={word} onChange={(e) => setWord(e.target.value)} aria-label="名簿を名前で探す" style={{ minHeight: 44, borderRadius: 12, border: '1px solid #C9D4E2', padding: '0 12px', fontSize: 15 }} />
        <button type="submit" disabled={busy} style={primary}>名簿から探す</button>
        <button type="button" disabled={busy} onClick={() => void resolve(null)} style={plain}>見送る</button>
      </form>
      {found?.length === 0 && <p style={{ margin: 0 }}>見つかりませんでした。名字だけや、別の漢字でも試してください。</p>}
      {found && found.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {found.map((c) => {
            const last4 = (c.phone ?? '').replace(/\D/g, '').slice(-4)
            return (
              <li key={c.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #E3E9F1', paddingTop: 8 }}>
                <span>
                  <strong>{c.name}</strong>　{last4 ? `下4桁 ${last4}${last4 === req.phone4 ? '（一致）' : ''}` : '電話番号なし'}・{c.last_visit ? `最終来店 ${day(c.last_visit)}` : '来店記録なし'}
                </span>
                <button type="button" disabled={busy} onClick={() => void resolve(c)} style={primary}>この方につなぐ</button>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p role="alert" style={{ margin: 0, color: '#A0522D' }}>{error}</p>}
    </section>
  )
}
