import { NextResponse } from 'next/server'

// 予約の自動読み取り用サーバーは 2026-12-31 に廃止した。
// 外部へは何も送らない（ログイン情報も受け取らない）。予約は /salon/import のCSVで取り込む。
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: '自動連携は終了しました。サロンボードのCSVを取り込んでください',
      message: '自動連携は終了しました。サロンボードのCSVを取り込んでください',
    },
    { status: 410 }
  )
}
