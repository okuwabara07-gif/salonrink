import type { NextConfig } from "next";
// 他サイトへの埋め込み（クリックの乗っ取り）や、ファイル種別の誤認を防ぐ
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

const nextConfig: NextConfig = {
  turbopack: {},
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/index.html' },
        { source: '/lp', destination: '/lp/index.html' },
        { source: '/lp/customer', destination: '/lp-mock/customer.html' },
        { source: '/lp/salon', destination: '/lp-mock/salon.html' },
        { source: '/lp/partner', destination: '/lp-mock/partner.html' },
      ],
    };
  },
  async redirects() {
    return [
      // 2026-12-31 非公開：実績・提供中の機能と合わない記載があるため。直したらこの4行を外す（ページは残してある）
      { source: '/case-studies', destination: '/', permanent: false },
      { source: '/case-studies/:path*', destination: '/', permanent: false },
      { source: '/features', destination: '/pricing', permanent: false },
      { source: '/features/:path*', destination: '/pricing', permanent: false },
      // 2027-01-01 旧料金・見本レビューが残る古い写し。ファイルは残してあるので、行を外せば元に戻る
      // （SalonNav / Stylist Page v5 / Carte Sync Map の .dc.html はトップページの部品なので対象にしない）
      { source: '/story', destination: '/', permanent: false },
      { source: '/story/index.html', destination: '/', permanent: false },
      { source: '/Salonrink:rest(.*)\\.dc\\.html', destination: '/', permanent: false },
      { source: '/lp/:page(salon|customer)', destination: '/', permanent: false },
      { source: '/lp-mock/:page(salon|customer)\\.html', destination: '/', permanent: false },
      { source: '/neo/index.html', destination: '/', permanent: false },
      { source: '/v4/index.html', destination: '/', permanent: false },
      { source: '/lp-mock/index.html', destination: '/', permanent: false },
      { source: '/Salon:rest(.*v4)\\.dc\\.html', destination: '/', permanent: false },
      { source: '/lp/diagnosis.html', destination: '/neo/diagnosis.html', permanent: false },
      { source: '/tokushoho', destination: '/tokusho', permanent: false },
      { source: '/contact', destination: 'https://lin.ee/UDNlEOAA', permanent: false },
      { source: '/neo', destination: '/', permanent: true },
      { source: '/diagnosis.html', destination: '/neo/diagnosis.html', permanent: false },
      { source: '/quiz.html', destination: '/neo/quiz.html', permanent: false },
      { source: '/photo.html', destination: '/neo/photo.html', permanent: false },
      { source: '/dashboard/karte', destination: '/dashboard/customers', permanent: true },
      { source: '/dashboard/karte/:path*', destination: '/dashboard/customers/:path*', permanent: true },
      { source: '/dashboard/line', destination: '/dashboard/integrations/line', permanent: true },
      { source: '/dashboard/hotpepper', destination: '/dashboard/integrations/hotpepper', permanent: true },
      { source: '/dashboard/richmenu', destination: '/dashboard/integrations/richmenu', permanent: true },
      { source: '/dashboard/hpb-setup', destination: '/dashboard/integrations/hpb-setup', permanent: true },
      { source: '/dashboard/sync-status', destination: '/dashboard/integrations/sync-status', permanent: true },
      { source: '/dashboard/plan', destination: '/dashboard/more/plan', permanent: true },
      { source: '/dashboard/settings', destination: '/dashboard/more/settings', permanent: true },
    ];
  },
};

export default nextConfig;
