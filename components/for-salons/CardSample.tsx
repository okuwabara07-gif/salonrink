// 会員証の見本。色と並びは app/liff/_components/PassCard.tsx に合わせる
export default function CardSample() {
  return (
    <figure className="fs-card">
      <div role="img" aria-label="LINEで表示される会員証の見本。現在のポイント18P、あと7Pで特典と交換、前回の施術の記録が並んでいます">
        <p className="fs-card-name">あなたのサロン 会員証</p>
        <p className="fs-card-pt"><span>現在のポイント</span><b>18</b>P</p>
        <div className="fs-card-bar"><i /></div>
        <p className="fs-card-sub">あと7Pで、特典と交換できます</p>
        <dl>
          <dt>前回の施術</dt><dd>リタッチカラー</dd>
          <dt>髪の記録</dt><dd>やや明るめ・耳まわりは短め</dd>
        </dl>
      </div>
      <figcaption>画面は見本です。</figcaption>
    </figure>
  )
}
