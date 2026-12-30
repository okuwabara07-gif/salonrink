'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { SalonShell } from '../_components/SalonShell'
import { buildReservations, buildSales, decodeCsv, detect, FIELDS, parseCsv, type CsvKind, type RowError } from '@/lib/csv/salonboard'

const card: CSSProperties = { background: '#fff', borderRadius: 22, padding: '20px 22px', border: '1px solid #E3E9F1', boxShadow: '0 4px 14px rgba(40,70,120,.08)', display: 'flex', flexDirection: 'column', gap: 14 }
const button = (on: boolean): CSSProperties => ({ minHeight: 48, padding: '0 22px', borderRadius: 14, border: 'none', fontSize: 15, fontWeight: 700, cursor: on ? 'pointer' : 'default', color: '#fff', background: on ? '#2F6FC4' : '#A9B6C6' })

const KINDS: { key: CsvKind; title: string; how: string }[] = [
  { key: 'reservations', title: '1. 予約一覧', how: 'サロンボードの「予約管理」→「予約一覧」→「CSV出力」（1回1,000件まで）' },
  { key: 'sales', title: '2. 売上明細', how: 'サロンボードの「売上管理」→「売上明細」→「CSV出力」' },
]

type Result = {
  insert?: number; update?: number; matched?: number; amount?: number; points?: number | null
  done: number; skipped: RowError[]; saved?: boolean; after?: string | null
}

export default function ImportForm({ salonName }: { salonName: string }) {
  return (
    <SalonShell active="import" salonName={salonName}>
      <main style={{ padding: '34px 32px 60px', display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
        <header>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>CSV取り込み</h1>
          <p style={{ margin: '6px 0 0', color: '#4A5565' }}>
            サロンボードから書き出したファイルを選ぶと、予約と会計が入ります。サロンボードのIDとパスワードは入力しません。
          </p>
        </header>
        {KINDS.map((k) => <Importer key={k.key} kind={k.key} title={k.title} how={k.how} />)}
      </main>
    </SalonShell>
  )
}

function Importer({ kind, title, how }: { kind: CsvKind; title: string; how: string }) {
  const [file, setFile] = useState('')
  const [rows, setRows] = useState<string[][]>([])
  const [header, setHeader] = useState(0)
  const [map, setMap] = useState<Record<string, number>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const missing = useMemo(() => {
    const m = FIELDS[kind].filter((f) => f.required && map[f.key] === undefined).map((f) => f.label)
    if (kind === 'sales' && map.total === undefined && map.amount === undefined) m.push('金額（合計か1行ごとのどちらか）')
    return m
  }, [kind, map])
  const built = useMemo(() => {
    if (!rows.length || missing.length) return null
    return kind === 'sales' ? { ...buildSales(rows, header, map), assumedEnd: 0 } : buildReservations(rows, header, map)
  }, [kind, rows, header, map, missing])

  async function choose(f: File | undefined) {
    setResult(null); setError(''); setRows([]); setMap({}); setFile(f?.name ?? '')
    if (!f) return
    if (f.size > 10 * 1024 * 1024) return setError('ファイルが大きすぎます。期間を短くして書き出してください。')
    const parsed = parseCsv(decodeCsv(await f.arrayBuffer()))
    if (parsed.length < 2) return setError('中身を読めませんでした。CSVファイルか確かめてください。')
    const d = detect(parsed, kind)
    setRows(parsed); setHeader(d.header); setMap(d.map)
  }

  async function send(commit: boolean) {
    if (!built) return
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/salon/csv-import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, commit, rows: built.rows }) })
      const data = await res.json()
      if (!res.ok) setError(data.error ?? '取り込めませんでした')
      else setResult(data)
    } catch {
      setError('通信できませんでした。もう一度お試しください。')
    }
    setBusy(false)
  }

  const count = result ? (result.insert ?? 0) + (result.update ?? 0) + (result.matched ?? 0) : 0
  const problems = [...(built?.errors ?? []), ...(result?.skipped ?? [])]

  return (
    <section style={card} aria-label={title}>
      <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{title}</h2>
      <p style={{ margin: 0, color: '#4A5565' }}>{how}</p>
      <label style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontWeight: 700 }}>
        ファイル
        <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => void choose(e.target.files?.[0])} style={{ minHeight: 44, fontSize: 14 }} />
      </label>

      {rows.length > 0 && (
        <details open={missing.length > 0}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>列の対応を確かめる</summary>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10, marginTop: 10 }}>
            {FIELDS[kind].map((f) => (
              <label key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                <span>{f.label}{f.required ? '（必須）' : ''}</span>
                <select
                  value={map[f.key] ?? ''}
                  disabled={busy}
                  onChange={(e) => {
                    const next = { ...map }
                    if (e.target.value === '') delete next[f.key]
                    else next[f.key] = Number(e.target.value)
                    setMap(next); setResult(null)
                  }}
                  style={{ minHeight: 44, borderRadius: 10, border: '1px solid #C9D4E2', padding: '0 8px', fontSize: 14, background: '#fff' }}
                >
                  <option value="">なし</option>
                  {rows[header].map((h, i) => <option key={i} value={i}>{h.trim() || `${i + 1}列目`}</option>)}
                </select>
              </label>
            ))}
          </div>
        </details>
      )}
      {rows.length > 0 && missing.length > 0 && <p style={{ margin: 0, color: '#A0522D' }}>「{missing.join('」「')}」の列を選んでください。</p>}

      {built && !result && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
          <button type="button" disabled={busy || !built.rows.length} onClick={() => void send(false)} style={button(!busy && built.rows.length > 0)}>
            {busy ? '確認中' : `${built.rows.length}件の内容を確認する`}
          </button>
          {built.assumedEnd > 0 && <span>{built.assumedEnd}件は終了時間がないため、60分として入れます。</span>}
        </div>
      )}

      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} role="status">
          <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {result.saved ? '取り込みました。' : 'まだ保存していません。'}
            {kind === 'sales'
              ? `会計 ${result.matched}件、合計 ${(result.amount ?? 0).toLocaleString()}円`
              : `新しい予約 ${result.insert}件、更新 ${result.update}件`}
            {result.done > 0 && `（会計登録済み ${result.done}件はそのまま）`}
          </p>
          {typeof result.points === 'number' && result.points > 0 && !result.saved && <p style={{ margin: 0 }}>保存すると、購入ポイント 約{result.points.toLocaleString()}Pがお客様に付きます。</p>}
          {result.after && <p style={{ margin: 0, color: '#A0522D' }}>{result.after}</p>}
          {!result.saved && (
            <div><button type="button" disabled={busy || !count} onClick={() => void send(true)} style={button(!busy && count > 0)}>{busy ? '保存中' : 'この内容で保存する'}</button></div>
          )}
        </div>
      )}
      {error && <p role="alert" style={{ margin: 0, color: '#A0522D', fontWeight: 700 }}>{error}</p>}
      {problems.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', color: '#A0522D', fontWeight: 700, minHeight: 32 }}>取り込まない行 {problems.length}件</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            {problems.slice(0, 100).map((p, i) => <li key={i}>{p.row}行目：{p.reason}</li>)}
          </ul>
        </details>
      )}
      {file && <span style={{ fontSize: 12, color: '#66716A' }}>{file}</span>}
    </section>
  )
}
