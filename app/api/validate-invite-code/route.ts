import { createAdminClient } from '@/lib/supabase/admin'
import { allowRequest } from '@/lib/security/rate-limit'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  if (!allowRequest(req, 'invite', 10, 600000)) {
    return NextResponse.json({ valid: false, error: 'しばらく待ってから、もう一度お試しください' }, { status: 429 })
  }
  try {
    const { code } = await req.json()

    if (!code || typeof code !== 'string' || code.length > 64) {
      return NextResponse.json(
        { valid: false, error: 'コードを入力してください' },
        { status: 400 }
      )
    }

    const supabase = createAdminClient()
    const { data: inviteCode, error } = await supabase
      .from('invite_codes')
      .select('id, code, is_active, usage_count')
      .eq('code', code.toUpperCase())
      .single()

    if (error) {
      console.log('Supabase query error:', error)
    }

    if (error || !inviteCode) {
      return NextResponse.json(
        { valid: false, error: '無効な招待コードです' },
        { status: 400 }
      )
    }

    if (!inviteCode.is_active) {
      return NextResponse.json(
        { valid: false, error: 'このコードは使用できません' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      valid: true,
      plan: 'free',
      message: '招待コードが有効です'
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Validate invite code error:', errorMessage)
    return NextResponse.json(
      { valid: false, error: 'コード検証に失敗しました' },
      { status: 500 }
    )
  }
}
