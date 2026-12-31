import Link from 'next/link'

export default function HotpepperPage() {
  return (
    <main style={{ padding: 'clamp(24px, 5vw, 40px)', maxWidth: 800, margin: '0 auto' }}>
      <h1 style={{ fontSize: 'clamp(22px, 5vw, 28px)', fontWeight: 500, color: '#1A1018', marginBottom: 24 }}>
        ホットペッパー連携
      </h1>
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: 'clamp(20px, 5vw, 32px)',
          boxShadow: '0 2px 20px rgba(0,0,0,0.06)',
          color: '#4A3F37',
          fontSize: 15,
          lineHeight: 1.9,
        }}
      >
        <p style={{ margin: '0 0 12px' }}>
          予約は、サロンボードから書き出したCSVで取り込みます。
        </p>
        <p style={{ margin: '0 0 24px' }}>
          サロンボードのログインIDとパスワードは必要ありません。この画面での入力と自動連携は終了しました。
        </p>
        <Link
          href="/salon/import"
          style={{
            display: 'inline-block',
            background: '#8A6F52',
            color: '#fff',
            borderRadius: 10,
            padding: '14px 28px',
            fontSize: 15,
            fontWeight: 500,
            textDecoration: 'none',
          }}
        >
          CSVを取り込む
        </Link>
      </div>
    </main>
  )
}
