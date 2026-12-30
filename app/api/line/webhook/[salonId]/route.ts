import { createAdminClient } from '@/lib/supabase/admin'
import { getLineCredentials } from '@/lib/salon-line-credentials'
import { isButtonText, NOTIFY, quickReply, replyFor, TALK, topicsOf, URGENT, type ReplyFacts, type Topic } from '@/lib/line/auto-reply'
import crypto from 'crypto'
import https from 'https'

// LINE signature verification (per-salon secret)
function verifyLineSignature(body: string, signature: string, channelSecret: string): boolean {
  const hash = crypto.createHmac('sha256', channelSecret).update(body).digest('base64')
  return hash === signature
}

// LINE メッセージ送信 (per-salon token)
async function replyMessage(replyToken: string, messages: any[], channelToken: string) {
  const payload = JSON.stringify({ replyToken, messages })
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.line.me',
      path: '/v2/bot/message/reply',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'Authorization': `Bearer ${channelToken}`,
      },
    }
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => resolve({ status: res.statusCode, data }))
    })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ salonId: string }> }
) {
  const { salonId } = await params
  return new Response(JSON.stringify({ status: 'ok', salonId }), { status: 200 })
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ salonId: string }> }
) {
  try {
    const { salonId } = await params

    // salonごとの資格情報を取得
    const creds = await getLineCredentials(salonId)
    if (!creds) {
      console.error(`LINE credentials not configured for salon: ${salonId}`)
      return new Response('LINE not configured', { status: 404 })
    }

    // Signature verification
    const signature = request.headers.get('x-line-signature') || ''
    const body = await request.text()

    if (!verifyLineSignature(body, signature, creds.channelSecret)) {
      console.error(`Invalid LINE signature for salon: ${salonId}`)
      return new Response('Invalid signature', { status: 403 })
    }

    const events = JSON.parse(body).events || []

    for (const event of events) {
      await handleEvent(event, salonId, creds.channelToken)
    }

    return new Response(JSON.stringify({ status: 'ok' }), { status: 200 })
  } catch (error) {
    console.error('LINE webhook error:', error)
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 })
  }
}

async function handleEvent(event: any, salonId: string, channelToken: string) {
  if ((event.type === 'follow' || event.type === 'message') && (await usesPass(salonId))) {
    if (event.type === 'message') await autoReply(event, salonId, channelToken)
    return
  }
  if (event.type === 'follow') {
    await handleFollow(event, salonId, channelToken)
  } else if (event.type === 'message' && event.message.type === 'text') {
    await handleMessage(event, salonId, channelToken)
  } else if (event.type === 'postback') {
    await handlePostback(event, salonId, channelToken)
  }
}

/** 予約をホットペッパーで受けるサロンか。会員証の登録画面でお客様をつなぐので、ここでは顧客登録をしない */
async function usesPass(salonId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('pass_programs')
    .select('enabled, reserve_url')
    .eq('salon_id', salonId)
    .maybeSingle()
  // 確かめられないときは、誤った案内を送らない側に倒す
  return !!error || !!(data?.enabled && data.reserve_url)
}

const HOUR = 3600e3

/** 用件を読み取って案内を返し、人の対応が要るものは店の人に知らせる */
async function autoReply(event: any, salonId: string, channelToken: string) {
  const userId = event.source?.userId
  const eventId = event.webhookEventId
  if (event.source?.type !== 'user' || !userId || !eventId) return

  const db = createAdminClient()
  const { data: conf } = await db.from('line_auto_reply_settings').select('enabled, links').eq('salon_id', salonId).maybeSingle()
  if (!conf?.enabled) return
  const facts = conf.links as ReplyFacts

  const text: string = event.message.type === 'text' ? (event.message.text ?? '') : ''
  let topics: Topic[] = event.message.type === 'text' ? topicsOf(text) : event.message.type === 'sticker' ? ['thanks'] : ['human']
  // 答えられる事実がない用件は、推測で返さず店の人につなぐ
  if (topics[0] !== 'thanks') {
    const known = topics.filter((t) => replyFor(t, facts) !== null)
    topics = known.length ? known : ['other']
  }

  // 同じ通知が2回届いても1回しか返さない
  const { error: seen } = await db.from('line_inbound_log').insert({ event_id: eventId, salon_id: salonId, line_user_id: userId, topic: topics.join(',') })
  if (seen) return
  const { data: past } = await db.from('line_inbound_log').select('topic, notified, created_at').eq('salon_id', salonId)
    .eq('line_user_id', userId).neq('event_id', eventId).gte('created_at', new Date(Date.now() - 24 * HOUR).toISOString())

  const main = topics[0]
  const notice = NOTIFY[main]
  const lastNotice = Math.max(0, ...(past ?? []).filter((p) => p.notified).map((p) => Date.parse(p.created_at as string)))
  let notified = false
  // 同じ用件の通知は1時間に1回。急ぎの用件は毎回
  const same = (past ?? []).some((p) => p.notified && (p.topic as string).split(',')[0] === main && Date.parse(p.created_at as string) > Date.now() - HOUR)
  if (notice && (URGENT.includes(main) || !same)) notified = await notifyOwner(salonId, notice)

  // 店の人につないだあと24時間は会話の途中とみなし、ボタンと急ぎの用件だけに答える
  const talking = (past ?? []).some((p) => TALK.includes((p.topic as string).split(',')[0] as Topic))
  // 読み取れない文が続いたときは、短い返信にする
  const again = main === 'other' && (past ?? []).some((p) => p.topic === 'other' && Date.parse(p.created_at as string) > Date.now() - HOUR)
  let replied = false
  if (main !== 'thanks' && (!talking || isButtonText(text) || URGENT.includes(main))) {
    const messages: Record<string, unknown>[] = topics.map((t) => ({ type: 'text', text: again ? 'ありがとうございます。こちらもあわせて、お店の者が確認してお返事します。' : replyFor(t, facts) }))
    messages[messages.length - 1].quickReply = quickReply(topics, facts)
    const res = (await replyMessage(event.replyToken, messages, channelToken).catch(() => null)) as { status?: number; data?: string } | null
    replied = res?.status === 200
    if (!replied) {
      console.error(`[auto-reply] 返信に失敗: ${res?.status ?? 'network'} ${(res?.data ?? '').slice(0, 300)}`)
      if (!notified) notified = await notifyOwner(salonId, '自動返信を送れなかったメッセージです。')
    }
  } else if (main !== 'thanks' && !notified && Date.now() - lastNotice > HOUR) {
    notified = await notifyOwner(salonId, 'ご相談中のお客様から、続きのメッセージです。')
  }
  await db.from('line_inbound_log').update({ replied, notified }).eq('event_id', eventId)
}

async function notifyOwner(salonId: string, notice: string): Promise<boolean> {
  const token = process.env.LINE_OWNER_CHANNEL_ACCESS_TOKEN
  const db = createAdminClient()
  const { data: owner } = await db.from('owner_line_links').select('line_user_id').eq('salon_id', salonId).eq('status', 'active').limit(1).maybeSingle()
  if (!token || !owner) return false
  const hour = new Date(Date.now() + 9 * HOUR).getUTCHours()
  try {
    const r = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        to: owner.line_user_id,
        notificationDisabled: hour < 8 || hour >= 22,
        messages: [{ type: 'text', text: `お店のLINEに届きました。\n${notice}\nhttps://chat.line.biz/` }],
      }),
    })
    if (!r.ok) console.error(`[auto-reply] 店への通知に失敗: ${r.status}`)
    return r.ok
  } catch {
    return false
  }
}

async function handleFollow(event: any, salonId: string, channelToken: string) {
  const userId = event.source.userId
  const replyToken = event.replyToken

  const supabase = createAdminClient()

  // 既存顧客チェック (同一salon内)
  const { data: existingCustomer } = await supabase
    .from('customers')
    .select('*')
    .eq('line_user_id', userId)
    .eq('salon_id', salonId)
    .maybeSingle()

  if (existingCustomer) {
    console.log(`既存顧客フォロー: salon=${salonId} user=${userId}`)
    return
  }

  // salon_id を含めて顧客登録
  const { error } = await supabase.from('customers').insert({
    salon_id: salonId,
    line_user_id: userId,
  })

  if (error) {
    console.error('顧客登録エラー:', error)
  }

  await replyMessage(
    replyToken,
    [{
      type: 'text',
      text: 'SalonRink へようこそ！\n\n予約管理とリマインド通知をお送りします。\n\nご不明な点は「ヘルプ」と送ってください。',
    }],
    channelToken
  )

  console.log(`新規顧客登録: salon=${salonId} user=${userId}`)
}

async function handleMessage(event: any, salonId: string, channelToken: string) {
  const userId = event.source.userId
  const text = event.message.text
  const replyToken = event.replyToken
  const timestamp = new Date(event.timestamp)

  const supabase = createAdminClient()

  if (text.includes('予約') || text.includes('よやく')) {
    const { data: customer } = await supabase
      .from('customers')
      .select('*')
      .eq('line_user_id', userId)
      .eq('salon_id', salonId)
      .maybeSingle()

    if (!customer) {
      await replyMessage(
        replyToken,
        [{ type: 'text', text: '申し訳ございません。\n顧客情報が見つかりませんでした。\n\nスタッフまでお問い合わせください。' }],
        channelToken
      )
      return
    }

    const { data: reservation, error } = await supabase
      .from('reservations')
      .insert({
        salon_id: salonId,
        customer_id: customer.id,
        customer_name: customer.name,
        line_user_id: userId,
        requested_datetime: timestamp.toISOString(),
        status: 'pending',
        source: 'line',
        line_message_id: event.message.id,
      })
      .select('id')
      .single()

    if (error) {
      console.error('予約作成エラー:', error)
      await replyMessage(
        replyToken,
        [{ type: 'text', text: '予約作成に失敗しました。\nもう一度お試しください。' }],
        channelToken
      )
      return
    }

    await replyMessage(
      replyToken,
      [{ type: 'text', text: `予約リクエストを受け付けました。\n\nお客様: ${customer.name}\n\nスタッフが確認後、ご連絡いたします。` }],
      channelToken
    )

    console.log(`予約リクエスト受信: salon=${salonId} customer=${customer.name}`)
  } else if (text.includes('キャンセル') || text.includes('cancel')) {
    const { data: reservation } = await supabase
      .from('reservations')
      .select('*')
      .eq('line_user_id', userId)
      .eq('salon_id', salonId)
      .eq('status', 'confirmed')
      .order('requested_datetime', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!reservation) {
      await replyMessage(
        replyToken,
        [{ type: 'text', text: 'キャンセル対象の予約が見つかりません。' }],
        channelToken
      )
      return
    }

    await supabase.from('reservations').update({ status: 'cancelled' }).eq('id', reservation.id)

    await replyMessage(
      replyToken,
      [{ type: 'text', text: '予約をキャンセルしました。\n\nご利用ありがとうございました。' }],
      channelToken
    )

    console.log(`予約キャンセル: salon=${salonId} customer=${reservation.customer_name}`)
  }
}

async function handlePostback(event: any, salonId: string, channelToken: string) {
  const replyToken = event.replyToken
  const data = event.postback.data

  const supabase = createAdminClient()

  const params = new URLSearchParams(data)
  const action = params.get('action')

  if (action === 'confirm_reservation') {
    const reservationId = params.get('reservation_id')
    if (reservationId) {
      const { data: reservation, error } = await supabase
        .from('reservations')
        .update({ status: 'confirmed' })
        .eq('id', reservationId)
        .eq('salon_id', salonId)
        .select('*')
        .single()

      if (!error && reservation) {
        await replyMessage(
          replyToken,
          [{ type: 'text', text: `ご予約を確認いたしました。\n\nお客様: ${reservation.customer_name}\n日時: ${new Date(reservation.requested_datetime).toLocaleString('ja-JP')}\n\nご来店をお待ちしております。` }],
          channelToken
        )
        console.log(`予約確認: salon=${salonId} reservation=${reservationId}`)
      }
    }
  } else if (action === 'cancel_reservation') {
    const reservationId = params.get('reservation_id')
    if (reservationId) {
      const { data: reservation, error } = await supabase
        .from('reservations')
        .update({ status: 'cancelled' })
        .eq('id', reservationId)
        .eq('salon_id', salonId)
        .select('*')
        .single()

      if (!error && reservation) {
        await replyMessage(
          replyToken,
          [{ type: 'text', text: `予約をキャンセルしました。\n\nお客様: ${reservation.customer_name}\n\nご利用ありがとうございました。` }],
          channelToken
        )
        console.log(`予約キャンセル: salon=${salonId} reservation=${reservationId}`)
      }
    }
  }
}
