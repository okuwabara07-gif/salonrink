import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createAdminClient } from '@/lib/supabase/admin'

// 費用の確認メール。ai-gate だけが呼ぶ。送り先は app_secrets の owner_alert_email に固定し、呼び出し側からは変えられない
const NEXT: Record<string, string> = {
  block: 'AIを使う処理は、全事業で止まっています。お客様向けのAI診断や自動投稿の文章づくりも動きません。\n\n再開するときは、Claudeに「AIを再開して」と送ってください。広げる金額も決められます（例：あと500円だけ）。',
  single: 'この処理だけを止めました。ほかの処理は動いています。\n\n進めてよければ、Claudeに「この処理を進めて」と送ってください。',
  unknown: 'この処理だけを止めました。ほかの処理は動いています。\n\n進めてよければ、Claudeに「この処理を進めて」と送ってください。',
  newkey: '処理は止めていません。Claudeに「AIの鍵を確認して」と送ってください。',
}

export async function POST(req: NextRequest) {
  const db = createAdminClient()
  const { data } = await db.from('app_secrets').select('key, value').in('key', ['cron_internal_key', 'owner_alert_email'])
  const get = (key: string) => (data?.find((row) => row.key === key)?.value as string | undefined) ?? ''
  const given = Buffer.from(req.headers.get('x-cron-key') ?? '')
  const want = Buffer.from(get('cron_internal_key'))
  if (want.length < 16 || given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as { kind?: string; reason?: string } | null
  const kind = body?.kind ?? ''
  const to = get('owner_alert_email')
  if (!NEXT[kind] || typeof body?.reason !== 'string') return NextResponse.json({ error: 'bad request' }, { status: 400 })
  if (!to || !process.env.RESEND_API_KEY) return NextResponse.json({ error: 'mail not configured' }, { status: 500 })

  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'SalonRink <noreply@salonrink.com>',
    to,
    subject: kind === 'newkey' ? '【費用の確認】登録していないAIの鍵が使われました' : '【費用の確認】AIの処理を止めました',
    text: `${body.reason.slice(0, 500)}。\n\n${NEXT[kind]}\n\n金額は1ドル170円で計算した、多めの見込みです。`,
  })
  if (error) {
    console.error('[cost-alert] send failed:', error.name)
    return NextResponse.json({ error: 'send failed' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
