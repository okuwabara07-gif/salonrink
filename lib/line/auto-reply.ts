/** お客様向けLINEの自動返信。用件の読み取りと文面づくりだけを行い、送信はしない */

/** 店ごとの事実。入っていない項目は、推測で答えず店の人につなぐ */
export type ReplyFacts = {
  reserve_url: string
  menu_url?: string
  map_url?: string
  card_url?: string
  recruit_url?: string
  shop_url?: string
  shop?: string
  instagram_url?: string
  hours?: string
  access?: string
  price?: string
  compare?: string
  payment?: string
  duration?: string
  men?: string
  cut?: string
  blow?: string
  parking?: string
  child?: string
}

export type Topic =
  | 'order' | 'trouble' | 'allergy' | 'complaint' | 'late' | 'change' | 'human' | 'booking_check'
  | 'reserve' | 'duration' | 'price' | 'compare' | 'payment' | 'access' | 'parking' | 'hours'
  | 'first' | 'men' | 'cut' | 'blow' | 'child' | 'card' | 'recruit' | 'shop' | 'instagram' | 'hello' | 'thanks' | 'other'

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s　]/g, '')
const bare = (s: string) => norm(s).replace(/[・!?。、.,~〜ー♪☆★()（）「」]|\p{Extended_Pictographic}|\uFE0F/gu, '')

// 上から順に見る。人の対応が要るものを先に置く
const STAFF: [Topic, RegExp][] = [
  // 商品ページ（店頭受け取り）から届く決まった書き出し
  ['order', /^【商品の取り置き希望】/],
  ['trouble', /かゆ|痒|かぶれ|腫れ|はれて|湿疹|発疹|ひりひり|ヒリヒリ|ただれ|じんましん|蕁麻疹|水ぶくれ|(頭皮|地肌|皮膚|肌|頭|首|顔).{0,6}(痛|赤)/],
  ['allergy', /アレルギー|パッチテスト|ジアミン|敏感肌|妊娠|妊婦|授乳|持病|治療中|抗がん|服薬/],
  ['complaint', /返金|クレーム|やり直|お直し|直して(ほし|欲し|もら)|染まって(い)?な|染まりが|色が(違|入って(い)?な|すぐ落|落ちる|落ちた)|ムラ|まだら|最悪|ひどい|不満|がっかり/],
  ['late', /遅れ|遅刻|間に合(わ|い)|遅くな(り|る)/],
  ['change', /キャンセル|取り?消|変更|(日|時間|予約).{0,6}(変え|ずら|早め|遅らせ)|行けな(く|い)|行かれな/],
  ['human', /スタッフに相談|(人|担当|店員|スタッフ|美容師|オーナー).{0,5}(相談|話|つない|代わ|かわ|返信)|電話(番号|したい|で)|折り返し/],
]
const INFO: [Topic, RegExp][] = [
  ['booking_check', /予約(の|を|内容)?(確認|確かめ)|予約.{0,4}(取れて(い)?ます|できて(い)?ます|入って(い)?ます)|(何日|何時|いつ).{0,4}予約し/],
  ['reserve', /予約|よやく|空い(て|た)|空き|あいて(い)?ます|(1[0-2]|[1-9])月\d{1,2}|(1[0-2]|[1-9])\/\d{1,2}|\d{1,2}日|\d{1,2}時(?!間)|明日|あした|明後日|今日|本日|今から|これから行|来週|今週|再来週|週末|(月|火|水|木|金|土|日)曜|午前|午後/],
  ['duration', /所要|(時間|何分|何時間|どのくらい|どれくらい|どれぐらい).{0,6}(かか|掛か)|何分くらい|何時間くらい|(時間|分|どのくらい|くらい)で終わ/],
  ['price', /料金|値段|価格|いくら|費用|メニュー|リタッチ.{0,6}(円|いくら)|クーポン|割引/],
  ['compare', /違い|違う|どれが|どれに|おすすめ|オススメ|お勧め|種類|オーガニック|プレミアム|プラチナ|ヘナ|マニキュア/],
  ['payment', /支払|払い|払え|クレジット|カード(は|が|で|使|払|ok)|paypay|ペイペイ|現金|電子マネー|suica|キャッシュレス/],
  ['parking', /駐車|パーキング|駐輪|車で(行|来|伺)|自転車/],
  ['access', /場所|どこ(に|です|で)|住所|アクセス|行き方|地図|道順|道が|迷|何口|駅から/],
  ['hours', /営業|何時(から|まで)|定休|休み|休業|年末|年始|お盆|祝日|(開|やっ)て(い)?ます/],
  ['first', /はじめて|初めて|初回|新規|流れ/],
  ['men', /メンズ|男性|男でも|旦那|主人|夫(も|の|は)/],
  ['instagram', /インスタ|instagram/],
  ['shop', /商品|店販|取り置き|(シャンプー|トリートメント|オイル|ミルク|ヘアケア|スプレー|育毛).{0,8}(買|売|購入|販売|欲し|ほし)|(買え|購入)(ます|でき)|通販/],
  ['cut', /カット|パーマ|前髪だけ|縮毛|ストレート|ブリーチ/],
  ['blow', /ブロー|ドライヤー|乾か/],
  ['child', /子ども|子供|子連れ|こども|赤ちゃん|ベビーカー/],
  ['card', /会員証|ポイント|スタンプ|紙のカード/],
  ['recruit', /求人|採用|バイト|パート募集|働き(たい|方)|面接/],
]
const THANKS = new Set(['ありがとう', 'ありがとうございます', 'ありがとうございました', '有難うございます', '了解', '了解です', '了解しました', '承知しました', 'わかりました', '分かりました', 'はい', 'ok', 'おけ', 'よろしくお願いします', 'よろしくお願いいたします', '宜しくお願いします', '宜しくお願い致します', 'お願いします', '大丈夫です', 'いいえ', '助かります', '楽しみにしています'].map(bare))
const HELLO = /^(こんにちは|こんばんは|おはよう(ございます)?|はじめまして|初めまして|お世話になります|お世話になっております|質問です|すみません|メニューを見る|ほかの質問)$/

/** 用件を読み取る。人の対応が要るものは1つだけ、案内だけのものは2つまで返す */
export function topicsOf(text: string): Topic[] {
  const b = bare(text)
  if (!b) return ['other']
  if (THANKS.has(b)) return ['thanks']
  if (HELLO.test(b)) return ['hello']
  const t = norm(text)
  const staff = STAFF.find(([, re]) => re.test(t))
  if (staff) return [staff[0]]
  let hits = INFO.filter(([, re]) => re.test(t)).map(([k]) => k)
  // 「予約の確認」は新しい予約の案内と混ぜない。「何日が休み？」は日付だけで予約とみなさない
  if (hits.includes('booking_check')) hits = ['booking_check']
  if (hits.includes('compare') && !/料金|値段|価格|いくら|費用/.test(t)) hits = hits.filter((h) => h !== 'price')
  if (hits.length > 1 && hits.includes('reserve') && !/予約|空|あいて/.test(t)) hits = hits.filter((h) => h !== 'reserve')
  return hits.length ? hits.slice(0, 2) : ['other']
}

/** 店の人のLINEに知らせる用件と、その見出し */
export const NOTIFY: Partial<Record<Topic, string>> = {
  trouble: '【至急】施術後の体の不調についてのメッセージです。',
  late: '【至急】ご来店に遅れるというご連絡です。',
  change: '【確認】予約の変更・キャンセルのご連絡です。サロンボードも確かめてください。',
  complaint: '【確認】仕上がりやサービスについてのご相談です。',
  allergy: '【確認】アレルギーや体調についてのご相談です。',
  human: 'スタッフへの相談のご希望です。',
  order: '【注文】商品の取り置き希望です。在庫と受け取り日の返事をお願いします。',
  other: '自動では読み取れなかったメッセージです。',
}
export const URGENT: Topic[] = ['trouble', 'late', 'order']
/** このあと24時間は、人とお客様の会話中とみなす用件 */
export const TALK: Topic[] = ['trouble', 'allergy', 'complaint', 'late', 'human']

const STAFF_NOTE = 'お店の者がこのトークを読んで、お返事します。'
const book = (f: ReplyFacts) => `空いている時間は、こちらから見てそのままご予約いただけます。\n${f.reserve_url}`

/** 返す文。店の事実が足りないときは null（店の人につなぐ） */
export function replyFor(topic: Topic, f: ReplyFacts): string | null {
  switch (topic) {
    case 'order':
      return `取り置きのご希望をお送りいただき、ありがとうございます。在庫と受け取れる日を確認して、お店の者がこのトークでお返事します。お返事まで、取り置きはまだ決まっていません。\n\nお名前と受け取り希望日がまだの方は、続けてお送りください。お支払いは、受け取りのときに店頭でお願いします。`
    case 'shop':
      return f.shop_url ? [f.shop, `商品はこちらから選んで、取り置きをお申し込みいただけます。\n${f.shop_url}`].filter(Boolean).join('\n\n') : null
    case 'instagram':
      return f.instagram_url ? `お店の写真やお知らせは、Instagramでご覧いただけます。\n${f.instagram_url}` : null
    case 'trouble':
      return `ご不快な思いをされて、申し訳ございません。${STAFF_NOTE}\n\n染めた薬剤が残っているときは、よく洗い流してください。かゆみ・赤み・腫れが続くときは、早めに皮膚科を受診してください。息苦しさや顔の腫れがあるときは、すぐに119番へ連絡してください。`
    case 'allergy':
      return `お知らせいただき、ありがとうございます。お体にかかわることなので、自動ではお答えせず、${STAFF_NOTE}\n\n過去に染毛剤でかぶれたことがある方は、ご予約の前にこのトークでお知らせください。治療中や妊娠中の方は、かかりつけの医師にもご確認ください。`
    case 'complaint':
      return `ご不便をおかけして、申し訳ございません。${STAFF_NOTE}\n\nご来店の日と、気になっている点を、このトークへお送りください。お写真があると、より早く確認できます。`
    case 'late':
      return `ご連絡ありがとうございます。${STAFF_NOTE}\n\nお名前とご予約の時間、到着できそうな時間を、このトークへお送りください。遅れる時間によっては、施術の内容や時間をご相談させていただくことがあります。`
    case 'change':
      return `ご連絡ありがとうございます。この自動返信では、変更やキャンセルはまだ完了していません。\n\nホットペッパーでご予約の方は、ホットペッパーの「予約確認」の画面から、ご自身で変更・キャンセルができます。画面で手続きできないときは、お名前とご予約の日時をこのトークへお送りください。お店の者が確認します。\n\n新しい日時は、こちらからお取りいただけます。\n${f.reserve_url}`
    case 'human':
      return `かしこまりました。${STAFF_NOTE}\n\nご相談の内容を、このトークへそのままお送りください。お写真も送れます。`
    case 'booking_check':
      return `ご予約の内容は、ホットペッパーの「予約確認」の画面か、予約のときに届いたメールでご確認いただけます。\n\n見つからないときは「スタッフに相談」を押して、お名前をお送りください。`
    case 'reserve':
      return `${book(f)}\n\nこの画面で空いている時間が、いまお取りできる時間です。メニューと日時を選ぶと、その場でご予約が決まります。`
    case 'duration':
      return f.duration ? `${f.duration}\n\n${book(f)}` : null
    case 'price':
      return f.price || f.menu_url ? [f.price, f.menu_url && `すべてのメニューと最新の料金はこちらです。\n${f.menu_url}`].filter(Boolean).join('\n\n') : null
    case 'compare':
      return f.compare ? `${f.compare}\n\n迷ったときは、ご来店時に髪の状態を見ながらご相談いただけます。` : null
    case 'payment':
      return f.payment ?? null
    case 'parking':
      return f.parking ?? null
    case 'access':
      return f.access || f.map_url ? [f.access, f.map_url && `地図はこちらです。\n${f.map_url}`].filter(Boolean).join('\n\n') : null
    case 'hours':
      return f.hours ? `${f.hours}\n\nお休みの日は月によって変わります。${book(f)}` : null
    case 'first':
      return `はじめての方も、ご予約はこちらからお取りいただけます。\n${f.reserve_url}\n\n1. メニューと日時を選んで予約\n2. ご来店後、髪の状態とご希望の色をうかがいます\n3. 施術のあと、お会計\n\n染毛剤でかぶれたことがある方は、ご予約の前にこのトークでお知らせください。`
    case 'men':
      return f.men ? `${f.men}\n\n${book(f)}` : null
    case 'cut':
      return f.cut ?? null
    case 'blow':
      return f.blow ?? null
    case 'child':
      return f.child ?? null
    case 'card':
      return f.card_url ? `会員証とポイントは、こちらから見られます。はじめての方は、ご予約のときのお名前と電話番号の下4桁でご登録ください。\n${f.card_url}` : null
    case 'recruit':
      return f.recruit_url ? `スタッフ募集の内容は、こちらをご覧ください。\n${f.recruit_url}` : null
    case 'hello':
      return 'メッセージありがとうございます。知りたいことを、下のボタンから選んでください。そのまま文章で送っていただいても大丈夫です。'
    case 'other':
      return `メッセージありがとうございます。${STAFF_NOTE}\n\nお急ぎのときは、下のボタンからもお選びいただけます。ご予約は、こちらから空いている時間を見てお取りいただけます。\n${f.reserve_url}`
    default:
      return null
  }
}

type Button = { label: string; text?: string; uri?: string }
const BUTTONS: { topic: Topic; label: string; text: string; need?: keyof ReplyFacts }[] = [
  { topic: 'price', label: '料金を見る', text: '料金', need: 'menu_url' },
  { topic: 'compare', label: 'メニューの違い', text: 'メニューの違い', need: 'compare' },
  { topic: 'duration', label: 'かかる時間', text: '所要時間', need: 'duration' },
  { topic: 'first', label: 'はじめての方', text: 'はじめての方' },
  { topic: 'access', label: 'お店の場所', text: 'お店の場所', need: 'map_url' },
  { topic: 'hours', label: '営業時間', text: '営業時間', need: 'hours' },
  { topic: 'payment', label: '支払い方法', text: '支払い方法', need: 'payment' },
  { topic: 'card', label: '会員証・ポイント', text: '会員証', need: 'card_url' },
  { topic: 'shop', label: 'ヘアケア商品', text: 'ヘアケア商品', need: 'shop_url' },
  { topic: 'instagram', label: 'Instagram', text: 'インスタグラム', need: 'instagram_url' },
  { topic: 'change', label: '変更・キャンセル', text: '予約の変更・キャンセル' },
  { topic: 'human', label: 'スタッフに相談', text: 'スタッフに相談' },
]
const PRESSED = new Set(BUTTONS.map((b) => bare(b.text)))
/** ボタンと同じ言葉か。人との会話中でも、これには答える */
export const isButtonText = (text: string) => PRESSED.has(bare(text)) || ['予約', '料金', 'メニュー料金', '場所アクセス'].includes(bare(text))

/** 返信に付ける選択ボタン（LINEの上限は13個） */
export function buttonsFor(topics: Topic[], f: ReplyFacts): Button[] {
  const rest = BUTTONS.filter((b) => !topics.includes(b.topic) && (!b.need || f[b.need])).map(({ label, text }) => ({ label, text }))
  return [{ label: '空きを見て予約', uri: f.reserve_url }, ...rest].slice(0, 13)
}

export function quickReply(topics: Topic[], f: ReplyFacts) {
  return {
    items: buttonsFor(topics, f).map((b) => ({
      type: 'action',
      action: b.uri ? { type: 'uri', label: b.label, uri: b.uri } : { type: 'message', label: b.label, text: b.text },
    })),
  }
}
