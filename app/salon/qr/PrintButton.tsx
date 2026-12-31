'use client'

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      style={{ minHeight: 48, padding: '0 22px', borderRadius: 14, border: 'none', fontSize: 15, fontWeight: 700, cursor: 'pointer', background: '#2F6FC4', color: '#fff', maxWidth: 420 }}
    >
      A4で印刷する
    </button>
  )
}
