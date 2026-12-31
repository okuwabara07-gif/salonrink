import Anthropic from '@anthropic-ai/sdk'
import { aiGateUrl } from '@/lib/ai/gate'

const replyPrompt = `あなたは美容業界向けSaaS「SalonRink」のカスタマーサポート担当です。
顧客からの質問に丁寧に答えるメール返信文を作成してください。

製品情報:
- 「PASS」は0円。LINE会員証、店頭QRとPOP、会員一覧、来店前メモ、髪の記録、予約ページへのリンクが使える
- 「まるごと」は月980円(税込)。現在準備中で受付開始前。写真診断の高度解析、提案文の自動生成、サロンボードのCSV取り込みが入る予定
- 初期費用0円。導入支援(紙カードからの移行・POP作成・スタッフ説明)は8,000円で任意
- 契約期間の縛りなし。いつでも解約できる
- LINEの中で予約を完了する機能はない。今お使いの予約ページへ案内する
- 旧プラン(Light/Standard/Premium)は既存契約のみ継続。新規受付は終了
- 無料お試し期間という案内はしない(PASSが0円のため)

絶対ルール:
- 「保証」「絶対」「必ず」など過剰約束NG
- 他社のサービス名を出さない。他社を批判しない
- 上の製品情報にないことは「確認してご連絡します」と書き、推測で答えない
- 準備中の機能を、今使えるように書かない
- フォーマルすぎず、親しみやすく
- 末尾に「ご不明点があればこちらのメールにそのままご返信ください」

質問内容:
---
{body}
---

JSON形式で返答(前後の説明文不要):
{
  "reply_text": "返信本文(HTMLタグ不要、改行はそのまま)",
  "confidence": 0.0-1.0
}`

interface ReplyResult {
  reply_text: string
  confidence: number
}

export async function generateReply(body: string): Promise<ReplyResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return null

  const anthropic = new Anthropic({ baseURL: aiGateUrl('sr-reply'), apiKey })

  try {
    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      messages: [{ role: 'user', content: replyPrompt.replace('{body}', body) }],
    })

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    const cleaned = text.replace(/```json|```/g, '').trim()
    return JSON.parse(cleaned) as ReplyResult
  } catch (error) {
    console.error('[generate-reply] Failed:', error)
    return null
  }
}
