import type { NextConfig } from 'next';

const config: NextConfig = {
  devIndicators: false,
  experimental: { authInterrupts: true },
  images: {
    // Only workbook covers and interior previews are optimized; no remote sources.
    localPatterns: [{ pathname: '/covers/**', search: '' }, { pathname: '/previews/**', search: '' }],
    qualities: [75],
    formats: ['image/avif', 'image/webp'],
  },
  // The free workbook page moved from /samples (DEC-040); keep old links and bookmarks working.
  async redirects() {
    return [{ source: '/samples', destination: '/free-workbook', permanent: true }];
  },
  // Storefront locales (i18n Phase 1): proxy.ts rewrites into the app/[locale] tree using the request URL as
  // received, so the local 127.0.0.1 host is not renamed to `localhost` (which made the rewrite look external).
  skipProxyUrlNormalize: true,
};

export default config;
