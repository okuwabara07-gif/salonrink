import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Shell from '@/components/for-salons/Shell'
import RegisterLink from '@/components/for-salons/RegisterLink'
import { GUIDES, findGuide, jsonLd } from '@/lib/for-salons'

type Props = { params: Promise<{ slug: string }> }
const base = 'https://salonrink.com/for-salons'

export const dynamicParams = false
export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = findGuide((await params).slug)
  if (!g) return {}
  const url = `${base}/${g.slug}`
  return {
    title: `${g.title} | SalonRink`,
    description: g.description,
    alternates: { canonical: url },
    openGraph: { title: g.title, description: g.description, url, siteName: 'SalonRink', type: 'article', locale: 'ja_JP', images: ['/og-image.jpg'] },
    twitter: { card: 'summary_large_image', title: g.title, description: g.description, images: ['/og-image.jpg'] },
  }
}

export default async function GuidePage({ params }: Props) {
  const g = findGuide((await params).slug)
  if (!g) notFound()
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ホーム', item: 'https://salonrink.com' },
      { '@type': 'ListItem', position: 2, name: 'サロンの方へ', item: base },
      { '@type': 'ListItem', position: 3, name: g.h1, item: `${base}/${g.slug}` },
    ],
  }
  return (
    <Shell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbs) }} />
      <nav className="fs-note" aria-label="パンくず" style={{ marginTop: 18 }}><Link href="/">ホーム</Link> ＞ <Link href="/for-salons">サロンの方へ</Link></nav>
      <h1>{g.h1}</h1>
      <p>{g.lead}</p>
      {g.sections.map((s) => {
        const items = s.list?.map((x) => <li key={x}>{x}</li>)
        return (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {items && (s.ordered ? <ol>{items}</ol> : <ul>{items}</ul>)}
            {s.p?.map((x) => <p key={x}>{x}</p>)}
          </section>
        )
      })}
      <RegisterLink from={g.slug}>0円で会員証を始める</RegisterLink>
      <p className="fs-note">クレジットカードの登録は不要です。<Link href="/pricing">料金の詳細</Link></p>
      <h2>あわせて読む</h2>
      <ul>{g.related.map(findGuide).map((r) => r && <li key={r.slug}><Link href={`/for-salons/${r.slug}`}>{r.h1}</Link></li>)}</ul>
    </Shell>
  )
}
