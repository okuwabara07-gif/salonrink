/* カルテ・写真・決済などの送信に、LINEの本人確認用トークンを付ける。サーバー側がLINEに照会し、本人のデータだけを扱う */
(function () {
  var BASE = 'https://fmpmgilgvvfezursmyic.supabase.co/functions/v1/';
  var send = window.fetch;
  window.fetch = function (url, opt) {
    try {
      if (typeof url === 'string' && url.indexOf(BASE) === 0 && opt && typeof opt.body === 'string') {
        var body = JSON.parse(opt.body);
        var token = window.liff && window.liff.getAccessToken && window.liff.getAccessToken();
        if (token && body && typeof body === 'object' && !body.line_access_token) {
          body.line_access_token = token;
          opt = Object.assign({}, opt, { body: JSON.stringify(body) });
        }
      }
    } catch (e) { /* 付けられないときはそのまま送り、サーバー側で断る */ }
    return send.call(this, url, opt);
  };
})();
