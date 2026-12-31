import liff from '@line/liff'

/** 本人確認に使うLINEのアクセストークン。サーバー側でLINEに照会する */
export function lineToken(): string | null {
  try {
    return liff.getAccessToken()
  } catch {
    return null
  }
}
