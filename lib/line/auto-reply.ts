/** お客様向けLINEの自動返信。文面を決めるだけで、送信はしない */
export type ReplyLinks = { reserve_url: string; menu_url?: string; map_url?: string; card_url?: string; hours?: string }
export type Topic = 'reserve' | 'menu' | 'access' | 'card' | 'hours' | 'thanks' | 'other'

const WORDS: [Topic, string[]][] = [
  ['reserve', ['予約', 'ご予約', '予約する', '予約したい', '予約したいです', 'よやく', '空き', '空き状況', '空いてますか']],
  ['menu', ['メニュー・料金', 'メニュー料金', '料金', '料金表', 'メニュー', '値段', '価格', 'いくら', 'いくらですか']],
  ['access', ['場所・アクセス', '場所アクセス', '場所', 'アクセス', '住所', '地図', 'お店の場所', '行き方']],
  ['card', ['会員証', 'ポイント', 'ポイントカード', 'スタンプカード', '会員証を開く']],
  ['hours', ['営業時間', '定休日', '休み', 'お休み', '何時まで', '何時までですか']],
  ['thanks', ['ありがとう', 'ありがとうございます', 'ありがとうございました', '了解', '了解です', '了解しました', '承知しました', 'わかりました', '分かりました', 'はい', 'ok', 'よろしくお願いします', 'よろしくお願いいたします', 'お願いします', '大丈夫です']],
]

const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s・!！?？。、.,〜~ー♪☆★]|\p{Extended_Pictographic}|\uFE0F/gu, '')
const TOPICS = new Map(WORDS.flatMap(([t, ws]) => ws.map((w) => [key(w), t] as const)))

/** 短い決まった言葉だけを用件とみなす。文章は「other」にして人が読む */
export function topicOf(text: string): Topic {
  return TOPICS.get(key(text)) ?? 'other'
}

export function replyFor(topic: Topic, l: ReplyLinks): string | null {
  switch (topic) {
    case 'reserve':
      return `ご予約は、こちらから空いている時間を見てお取りいただけます。\n${l.reserve_url}\n\nご希望の時間が見つからないときは、ご希望の日時をこのトークへお送りください。`
    case 'menu':
      return l.menu_url ? `メニューと料金は、こちらでご覧いただけます。\n${l.menu_url}\n\n気になることがありましたら、このトークへお送りください。` : null
    case 'access':
      return l.map_url ? `お店の場所は、こちらの地図でご確認いただけます。\n${l.map_url}` : null
    case 'card':
      return l.card_url ? `会員証は、こちらから開けます。はじめての方は、ご予約のときのお名前と電話番号の下4桁でご登録ください。\n${l.card_url}` : null
    case 'hours':
      return l.hours ? `${l.hours}\n\n空いている日時は、こちらでご覧いただけます。\n${l.reserve_url}` : null
    case 'other':
      return `メッセージありがとうございます。お店の者が読んで、このトークでお返事します。\n\nこの自動返信の時点では、ご予約や変更・キャンセルは完了していません。すぐにご予約されたいときは、こちらからお取りいただけます。\n${l.reserve_url}`
    default:
      return null
  }
}
