import type { Metadata } from 'next'
import Link from 'next/link'
import Shell from '@/components/for-salons/Shell'
import CardSample from '@/components/for-salons/CardSample'
import RegisterLink from '@/components/for-salons/RegisterLink'
import { FAQS, GUIDES, jsonLd } from '@/lib/for-salons'

const url = 'https://salonrink.com/for-salons'
const title = '紙のポイントカードを0円でLINE会員証に｜美容室向け SalonRink'
const description = '美容室の紙ポイントカードを、0円でLINE会員証に。ポイント、来店前メモ、髪の記録、当日の来店一覧まで初期費用なしで始められます。'

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: 'SalonRink', type: 'website', locale: 'ja_JP', images: ['/og-image.jpg'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og-image.jpg'] },
}

export default function ForSalonsPage() {
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }
  return (
    <Shell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faq) }} />
      <h1>紙のポイントカードを、0円でLINE会員証に。</h1>
      <p>カードの印刷も、なくしたときの再発行もいりません。会員証とポイント、来店前のメモ、髪の記録が、お客さまのLINEにまとまります。</p>
      <RegisterLink from="for-salons">無料で始める</RegisterLink>
      <p className="fs-note">初期費用0円。クレジットカードの登録は不要です。</p>
      <CardSample />

      <h2>0円で使えるもの</h2>
      <ul>
        <li>LINE会員証、ポイントとポイント履歴</li>
        <li>来店前メモ、髪の記録</li>
        <li>当日の来店一覧</li>
        <li>今お使いの予約ページへのリンク、店頭POP</li>
      </ul>

      <h2>始め方</h2>
      <ol>
        <li>メールアドレスを入力し、届いたリンクを開く</li>
        <li>サロン名と担当者名を入力して登録する</li>
        <li>店頭で、お客さまにLINE会員証を案内する</li>
      </ol>

      <h2>追加できるもの（すべて税込）</h2>
      <table>
        <tbody>
          <tr><th scope="row">自動化</th><td>月1,500円<br />SALON BOARD連携、会計からの自動ポイント付与、薬剤メモの引き継ぎ</td></tr>
          <tr><th scope="row">通知</th><td>月800円<br />前日のリマインド、次回予約の案内、来店周期のお知らせ（配信の実費はサロンのLINE公式アカウントの料金）</td></tr>
          <tr><th scope="row">AI</th><td>月800円<br />写真診断の高度解析、提案文の自動生成</td></tr>
          <tr><th scope="row">導入支援</th><td>8,000円（任意・1回）<br />紙カードからの移行、POP作成、スタッフ説明</td></tr>
        </tbody>
      </table>
      <p><Link href="/pricing">料金の詳細を見る</Link></p>

      <h2>自分たちの店でも使っています</h2>
      <p>SalonRinkは、白髪染め専門店「キレイ鶴見店」を運営する会社が作っています。店頭で使いながら直しています。</p>

      <h2>切り替える前に読む</h2>
      <ul>{GUIDES.map((g) => <li key={g.slug}><Link href={`/for-salons/${g.slug}`}>{g.h1}</Link></li>)}</ul>

      <h2>よくある質問</h2>
      {FAQS.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
      <RegisterLink from="for-salons">無料で始める</RegisterLink>
    </Shell>
  )
}
