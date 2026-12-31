/**
 * POST /api/cron/send-step-email
 * Vercel Cron: 毎日 09:00 JST (00:00 UTC) 実行
 *
 * 役割:
 * - lp_leads から配信対象を抽出（Day 1/3/7/14）
 * - Resend でメール送信
 * - lead_events にイベント記録
 * - lp_leads の配信状況を更新
 */

import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Resend } from 'resend'
import { escapeHtml } from '@/lib/security/rate-limit'

let resendClient: Resend | null = null

function getResend(): Resend {
  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY)
  }
  return resendClient
}

interface Lead {
  id: string
  contact_name: string
  email: string
  created_at: string
  step_email_count: number
}

interface SendResult {
  success: boolean
  sent: {
    day1: number
    day3: number
    day7: number
    day14: number
  }
  failed: number
  error?: string
}

// ───── Helper: 認証チェック ─────

function validateCronSecret(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization')
  const secret = process.env.CRON_SECRET

  if (!secret) {
    return false
  }

  const expectedAuth = `Bearer ${secret}`
  return authHeader === expectedAuth
}

// ───── Helper: Lead 抽出関数 ─────

async function getLeadsByDay(
  supabase: any,
  day: 1 | 3 | 7 | 14
): Promise<Lead[]> {
  const now = new Date()
  let hoursAgo_start: number
  let hoursAgo_end: number
  let stepEmailCount: number

  switch (day) {
    case 1:
      hoursAgo_start = 12
      hoursAgo_end = 36
      stepEmailCount = 0
      break
    case 3:
      hoursAgo_start = 60
      hoursAgo_end = 84
      stepEmailCount = 1
      break
    case 7:
      hoursAgo_start = 156
      hoursAgo_end = 180
      stepEmailCount = 2
      break
    case 14:
      hoursAgo_start = 324
      hoursAgo_end = 348
      stepEmailCount = 3
      break
    default:
      return []
  }

  const startDate = new Date(now.getTime() - hoursAgo_start * 60 * 60 * 1000)
  const endDate = new Date(now.getTime() - hoursAgo_end * 60 * 60 * 1000)

  const { data, error } = await supabase
    .from('lp_leads')
    .select('id, contact_name, email, created_at, step_email_count')
    .eq('opted_out', false)
    .eq('step_email_count', stepEmailCount)
    .lte('created_at', startDate.toISOString())
    .gte('created_at', endDate.toISOString())

  if (error) {
    console.error(`getLeadsByDay(${day}) error:`, error)
    return []
  }

  return data || []
}

// ───── Helper: メールテンプレ生成 ─────

const REGISTER_URL = 'https://salonrink.com/register'
const LINE_URL = 'https://lin.ee/UDNlEOAA'

function layout(title: string, name: string, body: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Noto Sans JP', sans-serif; line-height: 1.7; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { font-size: 18px; font-weight: bold; margin-bottom: 20px; color: #2c2825; }
    .content { font-size: 15px; margin-bottom: 20px; }
    .cta { background: #7a5a1e; color: white; padding: 14px 24px; border-radius: 8px; text-decoration: none; display: inline-block; margin: 8px 0; font-weight: bold; }
    .footer { font-size: 12px; color: #666; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">${title}</div>
    <div class="content">
      <p>${name} 様</p>
      ${body}
      <p><a href="${REGISTER_URL}" class="cta">0円のPASSを始める</a></p>
      <p><a href="${LINE_URL}" target="_blank" rel="noopener noreferrer">LINEで相談する</a></p>
    </div>
    <div class="footer">
      <p>SalonRink 運営事務局（AOKAE合同会社）<br>
      <a href="https://salonrink.com">https://salonrink.com</a><br>
      お問い合わせ：info@aokae.net</p>
      <p>配信停止をご希望の場合は、info@aokae.net へ「配信停止」とお送りください。</p>
    </div>
  </div>
</body>
</html>
  `.trim()
}

function buildEmailHtml(day: 1 | 3 | 7 | 14, contactName: string): {
  subject: string
  html: string
} {
  const name = escapeHtml(contactName)
  switch (day) {
    case 1:
      return {
        subject: '【SalonRink】昨日はAI体験ありがとうございました',
        html: layout('AI体験ありがとうございました', name, `
      <p>このたびは、SalonRinkのAI体験をお試しいただき、ありがとうございました。</p>
      <p>SalonRinkは、お客様の髪の記録を残し、次の来店につなげるためのサービスです。</p>
      <p><strong>0円の「PASS」で使えるもの</strong><br>
      • LINE会員証、店頭QRとPOP<br>
      • 会員一覧、来店前メモ<br>
      • 髪の記録、予約ページへのリンク</p>
      <p>AIの機能が入る「まるごと」（月980円・税込）は、現在準備中です。</p>`),
      }
    case 3:
      return {
        subject: '【SalonRink】カルテの記入、何分かかっていますか?',
        html: layout('まずは1週間、時間を測ってみませんか', name, `
      <p>カルテの記入や、前回の記録を探す時間は、思ったより積み重なるものです。</p>
      <p>1週間だけ、次の2つを測ってみてください。</p>
      <p>• カルテの記入に、お客様1人あたり何分かかっているか<br>
      • 前回のカルテを探すのに、何分かかっているか</p>
      <p>「1人あたりの時間 × 1日の人数 × 営業日数」で、1か月分が分かります。
      見直すところが見つかったら、0円の「PASS」で、髪の記録と来店前メモを試してみてください。</p>`),
      }
    case 7:
      return {
        subject: '【SalonRink】今の予約方法のまま、0円で始められます',
        html: layout('今のやり方を変えずに始められます', name, `
      <p>新しい仕組みを入れるとき、心配なのは「今のやり方を変えること」ではないでしょうか。</p>
      <p>SalonRinkは、今お使いの予約ページをそのまま使います。LINEの中で予約を完了する機能はなく、予約ページへご案内する形です。</p>
      <p>• PASSは0円、初期費用も0円<br>
      • お支払い方法の登録は不要<br>
      • いつでも利用を終了できます</p>
      <p>紙カードからの移行やPOPの作成を任せたい場合は、導入支援（8,000円・任意）もあります。</p>`),
      }
    case 14:
      return {
        subject: '【SalonRink】最後のご案内です',
        html: layout('最後のご案内です', name, `
      <p>このご案内のメールは、今回が最後です。お読みいただき、ありがとうございました。</p>
      <p>0円の「PASS」は、必要になったときにいつでも始められます。
      導入のご相談は、LINEまたは info@aokae.net までお気軽にご連絡ください。</p>`),
      }
  }
}

// ───── Helper: メール送信 + DB更新 ─────

async function sendStepEmail(
  supabase: any,
  lead: Lead,
  day: 1 | 3 | 7 | 14
): Promise<{ success: boolean; error?: string }> {
  try {
    const { subject, html } = buildEmailHtml(day, lead.contact_name)

    // Resend で送信
    const result = await getResend().emails.send({
      from: 'noreply@salonrink.com',
      to: lead.email,
      subject,
      html,
    })

    if (result.error) {
      console.error(`sendStepEmail failed for lead ${lead.id}:`, result.error)
      return { success: false, error: result.error.message }
    }

    // lead_events に記録
    await supabase.from('lead_events').insert({
      lead_id: lead.id,
      event_type: 'email_sent',
      event_data: {
        template_id: `day${day}`,
        subject,
        sent_at: new Date().toISOString(),
      },
    })

    // lp_leads 更新
    await supabase
      .from('lp_leads')
      .update({
        last_emailed_at: new Date().toISOString(),
        step_email_count: lead.step_email_count + 1,
      })
      .eq('id', lead.id)

    return { success: true }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error'
    console.error(`sendStepEmail exception for lead ${lead.id}:`, errMsg)
    return { success: false, error: errMsg }
  }
}

// ───── Main Handler ─────

async function handleCronRequest(request: NextRequest): Promise<NextResponse> {
  // 認証チェック
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      {
        error: 'CRON_SECRET not configured',
        message: 'Environment variable CRON_SECRET is required',
      },
      { status: 500 }
    )
  }

  if (!validateCronSecret(request)) {
    console.warn('Unauthorized cron request')
    return NextResponse.json(
      { error: 'Unauthorized', message: 'Invalid or missing authorization' },
      { status: 401 }
    )
  }

  const supabase = createAdminClient()
  const result: SendResult = {
    success: true,
    sent: { day1: 0, day3: 0, day7: 0, day14: 0 },
    failed: 0,
  }

  try {
    // 各 day の配信対象を並列取得
    const [day1Leads, day3Leads, day7Leads, day14Leads] = await Promise.all([
      getLeadsByDay(supabase, 1),
      getLeadsByDay(supabase, 3),
      getLeadsByDay(supabase, 7),
      getLeadsByDay(supabase, 14),
    ])

    console.log(`[send-step-email] Found leads: Day1=${day1Leads.length}, Day3=${day3Leads.length}, Day7=${day7Leads.length}, Day14=${day14Leads.length}`)

    // 各 day のメール送信（順次実行、throttle）
    const dayConfigs = [
      { day: 1 as const, leads: day1Leads },
      { day: 3 as const, leads: day3Leads },
      { day: 7 as const, leads: day7Leads },
      { day: 14 as const, leads: day14Leads },
    ]

    for (const { day, leads } of dayConfigs) {
      for (const lead of leads) {
        const sendResult = await sendStepEmail(supabase, lead, day)

        if (sendResult.success) {
          result.sent[`day${day}` as keyof typeof result.sent]++
          console.log(`[send-step-email] Day ${day} sent to ${lead.email}`)
        } else {
          result.failed++
          console.error(`[send-step-email] Day ${day} failed for ${lead.email}: ${sendResult.error}`)
        }
      }
    }

    console.log(`[send-step-email] Complete. Sent: ${JSON.stringify(result.sent)}, Failed: ${result.failed}`)

    return NextResponse.json(result, { status: 200 })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Unknown error'
    console.error('[send-step-email] Fatal error:', errMsg)

    return NextResponse.json(
      {
        success: false,
        error: errMsg,
        sent: result.sent,
        failed: result.failed,
      },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleCronRequest(request)
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleCronRequest(request)
}
