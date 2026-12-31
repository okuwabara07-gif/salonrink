import { NextResponse, type NextRequest } from 'next/server'
import { incrementPostViews } from '@/lib/blog-db'

// 記事が実際に開かれたとき、ブラウザから1回だけ呼ばれる（components/BlogViewCounter.tsx）
export async function POST(req: NextRequest) {
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return NextResponse.json({ ok: false }, { status: 403 })
  const body = await req.json().catch(() => null)
  const slug = body?.slug
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,120}$/i.test(slug)) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  await incrementPostViews(slug)
  return new NextResponse(null, { status: 204 })
}
