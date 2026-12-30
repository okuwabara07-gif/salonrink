import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '無料で始める（サロン登録） | SalonRink',
  description: 'SalonRink（サロンリンク）への登録フローです。メールアドレスとサロン名だけで、今日からLINE会員証が使えます。',
  alternates: { canonical: 'https://salonrink.com/register' },
  robots: {
    index: true,
    follow: true,
  },
}

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
