import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getLineCredentials } from '@/lib/salon-line-credentials'

// 運用専用：Messaging API で設定した既定のリッチメニューを調べる・外す・新しく登録する。
// これが残っていると、LINE の管理画面で公開したメニューが表示されない。
// メニュー本体は消さないので、必要なら既定に戻せる。
const LINE = 'https://api.line.me/v2/bot'

type Menu = { richMenuId: string; name: string; areas?: { action?: { type?: string; uri?: string; text?: string } }[] }

export async function POST(req: NextRequest) {
  const db = createAdminClient()
  const { data: secret } = await db.from('app_secrets').select('value').eq('key', 'cron_internal_key').maybeSingle()
  const given = Buffer.from(req.headers.get('x-cron-key') ?? '')
  const want = Buffer.from((secret?.value as string | undefined) ?? '')
  if (want.length < 16 || given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as { salon_id?: string; clear?: boolean; set?: { menu: Record<string, unknown>; image: string } } | null
  if (!body?.salon_id) return NextResponse.json({ error: 'salon_id required' }, { status: 400 })
  const creds = await getLineCredentials(body.salon_id)
  if (!creds) return NextResponse.json({ error: 'line not configured' }, { status: 404 })
  const headers = { Authorization: `Bearer ${creds.channelToken}` }
  const call = async (path: string, method = 'GET') => {
    const r = await fetch(LINE + path, { method, headers, cache: 'no-store' })
    return { status: r.status, json: await r.json().catch(() => null) }
  }

  if (body.set) {
    // 画像は自分のサイトの /line/ に置いたものだけを使う
    if (!/^\/line\/[\w-]+\.jpg$/.test(body.set.image)) return NextResponse.json({ error: 'bad image' }, { status: 400 })
    const image = await fetch(new URL(body.set.image, req.nextUrl.origin), { cache: 'no-store' })
    if (!image.ok || !image.headers.get('content-type')?.includes('image/jpeg')) return NextResponse.json({ error: 'image not found' }, { status: 404 })
    const send = async (url: string, type: string, data: BodyInit | undefined) => {
      const r = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': type }, body: data })
      return { status: r.status, json: await r.json().catch(() => null) }
    }
    const old = (await call('/user/all/richmenu')).json?.richMenuId ?? null
    const made = await send(`${LINE}/richmenu`, 'application/json', JSON.stringify(body.set.menu))
    const id = made.json?.richMenuId as string | undefined
    if (made.status !== 200 || !id) return NextResponse.json({ step: 'create', ...made }, { status: 502 })
    const put = await send(`https://api-data.line.me/v2/bot/richmenu/${id}/content`, 'image/jpeg', await image.arrayBuffer())
    // 画像が入らなければ既定にせず、作りかけを消す
    if (put.status !== 200) {
      await call(`/richmenu/${id}`, 'DELETE')
      return NextResponse.json({ step: 'image', ...put }, { status: 502 })
    }
    const def = await send(`${LINE}/user/all/richmenu/${id}`, 'application/json', undefined)
    return NextResponse.json({ step: 'done', id, old, default_status: def.status, default_now: (await call('/user/all/richmenu')).json?.richMenuId ?? null })
  }

  const info = await call('/info')
  const hook = await call('/channel/webhook/endpoint')
  const list = await call('/richmenu/list')
  const before = await call('/user/all/richmenu')

  // 個人ごとに設定されたメニューは、既定より優先される
  const { data: people } = await db.from('customers').select('line_user_id').eq('salon_id', body.salon_id).not('line_user_id', 'is', null).limit(50)
  let personal = 0
  let personalCleared = 0
  for (const p of people ?? []) {
    const id = encodeURIComponent(p.line_user_id as string)
    if ((await call(`/user/${id}/richmenu`)).status !== 200) continue
    personal++
    if (body.clear === true && (await call(`/user/${id}/richmenu`, 'DELETE')).status === 200) personalCleared++
  }

  const cleared = body.clear === true && before.status === 200 ? (await call('/user/all/richmenu', 'DELETE')).status : null
  const after = body.clear === true ? await call('/user/all/richmenu') : null
  return NextResponse.json({
    account: info.json?.basicId ?? null,
    token_status: info.status,
    webhook: hook.json,
    default_before: before.json?.richMenuId ?? null,
    cleared,
    default_after: after ? (after.json?.richMenuId ?? null) : undefined,
    personal,
    personalCleared,
    menus: ((list.json?.richmenus ?? []) as Menu[]).map((m) => ({ id: m.richMenuId, name: m.name, actions: m.areas?.map((a) => a.action?.uri ?? a.action?.text ?? a.action?.type) })),
  })
}
