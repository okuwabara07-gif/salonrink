import PassCardPage from '../../pass/page'

// LINEのメニューから {ミニアプリURL}/pass で直接開く入口。
// LINEの部品は登録したページ(/liff/home)の下でしか動作が保証されないため、転送せずここで表示する。
export default function Page() {
  return <PassCardPage />
}
