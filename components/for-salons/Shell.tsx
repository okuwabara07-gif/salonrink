import Link from 'next/link'

const css = `
.fs{background:#FAF6EE;color:#1A1018;min-height:100vh;font-family:var(--font-noto-sans-jp),"Hiragino Sans",sans-serif;line-height:1.9;font-size:16px}
.fs a{color:#7A5A2E}
.fs-in{max-width:720px;margin:0 auto;padding:0 20px}
.fs-top{display:flex;justify-content:space-between;align-items:center;padding:18px 0;border-bottom:1px solid #E5DACA}
.fs-logo{font-family:var(--font-cormorant),serif;font-size:24px;text-decoration:none;color:#1A1018!important}
.fs h1,.fs h2{font-family:var(--font-serif),"Hiragino Mincho ProN",serif;font-weight:500;line-height:1.5;text-wrap:balance}
.fs h1{font-size:clamp(28px,7.6vw,44px);margin:40px 0 16px}
.fs h2{font-size:clamp(21px,5.4vw,27px);margin:52px 0 12px}
.fs h3{font-size:16px;margin:20px 0 2px}
.fs p{margin:0 0 14px}
.fs-cta{display:block;max-width:340px;margin:24px 0 8px;padding:15px 20px;background:#1A1018;color:#fff!important;text-align:center;text-decoration:none;font-weight:700;border-radius:4px}
.fs-cta:focus-visible,.fs a:focus-visible,.fs summary:focus-visible{outline:3px solid #B8966A;outline-offset:3px}
.fs-note{font-size:13px;color:#66594C}
.fs ul,.fs ol{padding-left:1.4em;margin:0 0 16px}.fs ul{list-style:disc}.fs ol{list-style:decimal}.fs li{margin-bottom:6px}
.fs table{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0 12px}
.fs th,.fs td{text-align:left;vertical-align:top;padding:11px 8px 11px 0;border-bottom:1px solid #E5DACA}
.fs th{white-space:nowrap;padding-right:16px}
.fs details{border-bottom:1px solid #E5DACA;padding:13px 0}.fs summary{cursor:pointer;font-weight:700}.fs details p{margin:8px 0 0}
.fs-card{margin:32px 0 0}
.fs-card>div{background:#fff;color:#2E2A24;border-radius:18px;padding:22px 20px 14px;max-width:360px;box-shadow:0 1px 0 #E5DDCF,0 18px 40px -26px rgba(46,42,36,.5)}
.fs .fs-card p{margin:0}.fs .fs-card-name{font-family:var(--font-serif),"Hiragino Mincho ProN",serif;font-size:17px}
.fs-card-pt{display:flex;align-items:baseline;gap:6px;padding:10px 0;font-size:20px}.fs-card-pt span{font-size:14px;color:#5F584E}.fs-card-pt b{font-family:var(--font-serif),serif;font-size:52px;font-weight:500;line-height:1}
.fs-card-bar{height:10px;border-radius:99px;background:#EFE8DA}.fs-card-bar i{display:block;height:100%;width:72%;border-radius:99px;background:#A98D4B}
.fs .fs-card-sub{font-size:14px;color:#8A6B2E;margin-top:8px}
.fs-card dl{display:grid;grid-template-columns:auto 1fr;gap:0 14px;margin:14px 0 0;border-top:1px solid #EFE8DA;padding-top:10px;font-size:14px}.fs-card dt{color:#5F584E}.fs-card dd{margin:0}
.fs-card figcaption{font-size:12px;color:#66594C;margin-top:10px}
.fs-foot{margin-top:60px;padding:24px 0 40px;border-top:1px solid #E5DACA;font-size:13px}
.fs-foot a{margin-right:16px;display:inline-block;padding:4px 0}
`

export default function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fs">
      <style>{css}</style>
      <div className="fs-in">
        <header className="fs-top">
          <Link href="/" className="fs-logo">SalonRink</Link>
          <Link href="/login">ログイン</Link>
        </header>
        <main>{children}</main>
        <footer className="fs-foot">
          <Link href="/for-salons">サロンの方へ</Link>
          <Link href="/pricing">料金</Link>
          <Link href="/company">会社情報</Link>
          <Link href="/privacy">プライバシー</Link>
          <Link href="/tokusho">特定商取引法</Link>
        </footer>
      </div>
    </div>
  )
}
