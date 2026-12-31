import { redirect } from 'next/navigation'

// 予約・前回の来店・美容師のひとことは、マイカルテにまとめた。古いリンクのために残す
export default async function SalonPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const env = (await searchParams).liffenv
  redirect(env === 'review' || env === 'dev' ? `/liff/karte?liffenv=${env}` : '/liff/karte')
}
