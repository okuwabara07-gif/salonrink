/** 会員証と店頭POPのデザイン。お店が /salon/qr で選ぶ */
export const PASS_THEMES = [
  { key: 'salon', label: '光の入るサロン', note: '人物なし。客層を選びません' },
  { key: 'evening', label: '夕暮れ', note: '写真を大きく見せます' },
  { key: 'mirror', label: '鏡の前', note: '深い緑で、カードらしい形' },
] as const
export type PassTheme = (typeof PASS_THEMES)[number]['key']
export const toPassTheme = (v: unknown): PassTheme => PASS_THEMES.find((t) => t.key === v)?.key ?? 'salon'

/** お店が変えられる言葉。空ならデザインごとの既定の言葉を使う。改行もそのまま出す */
export const PASS_WORDS = {
  headline: {
    label: 'POPの見出し', max: 36, lines: 3,
    presets: ['会員証を、\nLINEで\nお渡しします。', '会員証は、\nLINEの中へ。', 'きれいの\n続きを、\nLINEで。', '紙のカード、\n卒業しました。', 'いつもの\n美容室を、\nLINEに。', '会員証を\n忘れても、\n大丈夫。'],
  },
  lead: {
    label: 'POPの説明', max: 60, lines: 2,
    presets: ['LINEで読み取って、\nお名前を入れるだけ。', '紙のカードはいりません。\n登録は無料です。', 'はじめての方も、\n常連の方もどうぞ。', '分からないときは、\nスタッフが一緒に登録します。'],
  },
  welcome: {
    label: '登録画面のあいさつ', max: 36, lines: 2,
    presets: ['いつも\nありがとうございます', 'ようこそ\nお越しくださいました', 'はじめまして。\nどうぞよろしくお願いします'],
  },
} as const
export type PassWordKey = keyof typeof PASS_WORDS
export type PassWords = Partial<Record<PassWordKey, string>>

/** 長さと行数を守った言葉だけを取り出す */
export function toPassWords(v: unknown): PassWords {
  const src = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const out: PassWords = {}
  for (const k of Object.keys(PASS_WORDS) as PassWordKey[]) {
    if (typeof src[k] !== 'string') continue
    const t = (src[k] as string).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, PASS_WORDS[k].lines).join('\n').slice(0, PASS_WORDS[k].max)
    if (t) out[k] = t
  }
  return out
}
