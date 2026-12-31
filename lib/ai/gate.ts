// AIの利用料の関所（Supabase の ai-gate）。使った金額を記録し、上限を超えそうなら実行前に止めて本人へメールする。
// Anthropic を直接呼ばず、必ずこの住所を通す。source は呼び出し元の名前（英小文字とハイフン）
export const aiGateUrl = (source: string) =>
  `https://fmpmgilgvvfezursmyic.supabase.co/functions/v1/ai-gate/s/${source}`
