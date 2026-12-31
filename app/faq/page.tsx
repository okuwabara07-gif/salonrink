import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'よくあるご質問 | SalonRink',
  description: 'SalonRink導入・運用に関するよくあるご質問。PASS（0円）と「まるごと」（月980円・準備中）の内容、LINE会員証、予約、データの書き出しについてお答えします。',
  alternates: { canonical: 'https://salonrink.com/faq' },
};

const categories = [
  {
    name: '料金・契約',
    items: [
      { q: '料金はいくらですか?', a: '「PASS」は0円です。AIの機能が入る「まるごと」は月980円（税込）で、現在準備中です。初期費用はかかりません。' },
      { q: '「PASS」では何が使えますか?', a: 'LINE会員証、店頭QRとPOP、会員一覧、来店前メモ、髪の記録、予約ページへのリンクが使えます。' },
      { q: '「まるごと」はいつから使えますか?', a: '現在準備中で、受付開始前です。PASSの全機能に加えて、写真診断の高度解析、提案文の自動生成、サロンボードのCSV取り込みが入る予定です。受付を始めるまで料金はかかりません。' },
      { q: '始めるのにクレジットカードは必要ですか?', a: '不要です。PASS（0円）は、お支払い方法を登録せずに始められます。' },
      { q: '契約期間の縛りはありますか?', a: 'ありません。PASSは、いつでも利用を終了できます。有料プランも、マイページからいつでも解約できます。' },
      { q: '返金はありますか?', a: '日割りでの返金は行っておりません。サービスに重大な瑕疵があった場合はご相談ください。' },
      { q: '以前のプラン（Light・Standard・Premium）を使っています。どうなりますか?', a: '既存のご契約は、そのまま継続してご利用いただけます。新規の受付は終了しています。' },
    ],
  },
  {
    name: 'LINE会員証・予約',
    items: [
      { q: 'お客様は、どうやって会員証を作りますか?', a: 'お店に置いたQRコードをLINEで読み取り、お名前を入れると会員証ができます。' },
      { q: 'LINEの中で予約を完了できますか?', a: 'できません。お客様の画面から、今お使いの予約ページへご案内します。今の予約方法を変えずに使えます。' },
      { q: 'ホットペッパービューティーと連携できますか?', a: '予約は、ホットペッパービューティーの予約ページへご案内します。サロンボードから書き出したCSVの取り込みは、準備中の「まるごと」に入る予定です。' },
    ],
  },
  {
    name: '顧客情報・データ',
    items: [
      { q: '紙のカードやカルテから移行できますか?', a: '紙カードからの移行、POPの作成、スタッフの方への説明をまとめた「導入支援」（8,000円・任意）をご用意しています。' },
      { q: 'データを書き出せますか?', a: 'お客様の情報と予約の情報を、管理画面のアカウントページからCSVなどで書き出せます。' },
      { q: '個人情報はどのように扱われますか?', a: 'プライバシーポリシーに沿って取り扱います。詳しくはプライバシーポリシーのページをご覧ください。' },
    ],
  },
  {
    name: '使い方・サポート',
    items: [
      { q: 'スマホでも使えますか?', a: 'はい。スマホやタブレットのブラウザから使えます。専用アプリを入れる必要はありません。' },
      { q: '困ったときは、どこに聞けばよいですか?', a: 'LINEまたはメール（info@aokae.net）でご相談ください。' },
      { q: '複数の店舗で使いたい場合は?', a: '店舗の数や使い方をうかがって、ご案内します。お気軽にお問い合わせください。' },
      { q: '海外のサロンでも使えますか?', a: '現在は日本国内のみの対応です。' },
    ],
  },
];

export default function FaqPage() {
  return (
    <main style={{
      minHeight: '100vh',
      background: 'linear-gradient(160deg, #F2EAD8 0%, #FAF6EE 50%, #F2EAD8 100%)',
      fontFamily: 'Georgia, "Noto Serif JP", serif',
      color: '#2d2d2d',
    }}>
      <header style={{ padding: '24px 40px', borderBottom: '1px solid rgba(184,150,106,.3)' }}>
        <a href="/" style={{ textDecoration: 'none', lineHeight: 1, display: 'inline-block' }}>
          <div style={{ fontSize: 24, fontWeight: 300, letterSpacing: 6, color: '#1A1018' }}>
            Salon<span style={{ color: '#B8966A' }}>Rink</span>
          </div>
        </a>
      </header>

      <article style={{ maxWidth: 820, margin: '0 auto', padding: '60px 24px 80px' }}>
        <div style={{ textAlign: 'center', marginBottom: 48 }}>
          <p style={{ fontSize: 12, letterSpacing: 4, color: '#B8966A', fontFamily: 'sans-serif', textTransform: 'uppercase', marginBottom: 12 }}>FAQ</p>
          <h1 style={{ fontSize: 36, fontWeight: 300, letterSpacing: 3, color: '#1A1018', marginBottom: 12 }}>よくあるご質問</h1>
          <p style={{ fontSize: 14, color: '#7A6E64', fontFamily: 'sans-serif' }}>
            サロンオーナー様からよくいただくご質問をまとめました
          </p>
        </div>

        {categories.map((cat) => (
          <section key={cat.name} style={{ marginBottom: 48 }}>
            <h2 style={{ fontSize: 20, fontWeight: 400, letterSpacing: 3, marginBottom: 20, color: '#3d2b1f', paddingBottom: 10, borderBottom: '1px solid #c8a97e' }}>
              {cat.name}
            </h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {cat.items.map((item, i) => (
                <details key={i} style={{ padding: 18, background: '#fff', borderRadius: 10, border: '1px solid #e8ddd4' }}>
                  <summary style={{ fontSize: 14, fontWeight: 600, color: '#1A1018', cursor: 'pointer', fontFamily: 'sans-serif' }}>
                    {item.q}
                  </summary>
                  <p style={{ fontSize: 13, lineHeight: 1.8, color: '#5a4a3f', marginTop: 12, fontFamily: 'sans-serif' }}>
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        ))}

        <section style={{ marginTop: 48, padding: 32, background: '#1A1018', borderRadius: 12, textAlign: 'center', color: '#FAF6EE' }}>
          <h2 style={{ fontSize: 18, fontWeight: 400, letterSpacing: 2, marginBottom: 12 }}>解決しないご質問は</h2>
          <p style={{ fontSize: 13, opacity: 0.85, marginBottom: 20, fontFamily: 'sans-serif', lineHeight: 1.8 }}>
            上記に記載のない内容は、お気軽にお問い合わせください。
          </p>
          <a href="/contact" style={{
            display: 'inline-block', padding: '12px 28px', background: '#FAF6EE', color: '#1A1018',
            textDecoration: 'none', fontSize: 13, fontWeight: 600, fontFamily: 'sans-serif', borderRadius: 6,
          }}>お問い合わせ →</a>
        </section>
      </article>
    </main>
  );
}
