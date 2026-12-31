import type { NextConfig } from 'next';
import { builtPictures } from './lib/shop/built.ts';
import { buildMarks } from './lib/site/environment.ts';

const config: NextConfig = {
  devIndicators: false,
  // Which host built this, for a running function that is not told (lib/site/environment.ts).
  // Inside pages and made picture sizes are not in the repository: the pages offer what this build has (lib/shop/built.ts).
  // Pages whose files are not confirmed as the ones on sale need the second switch, which only the owner's local review sets.
  env: { ...buildMarks(process.env), ...builtPictures(process.cwd()), PENDING_PREVIEWS: process.env.COCONENNE_PENDING_PREVIEWS === '1' ? '1' : '' },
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
  // SEO Phase 2 (DEC-087): the brand icons and social cards change only with a new file set (scripts/brand-assets.mjs);
  // browsers and crawlers may keep them a day and refresh in the background for a week.
  async headers() {
    const cache = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }];
    return [
      { source: '/:icon(favicon\\.ico|favicon-16\\.png|favicon-32\\.png|favicon-48\\.png|icon\\.svg|icon-96\\.png|icon-192\\.png|icon-512\\.png|apple-touch-icon\\.png)', headers: cache },
      { source: '/og/:card*', headers: cache },
      // Portfolio pictures and footage carry a content hash in their names (lib/portfolio/assets.ts): never changed in place.
      { source: '/portfolio/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Product pictures are named after their content (scripts/shop-pictures.mjs).
      { source: '/shop-pictures/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Fonts live in a folder named after their version (lib/i18n/fonts.ts).
      { source: '/webfonts/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
  // Storefront locales (i18n Phase 1): proxy.ts rewrites into the app/[locale] tree using the request URL as
  // received, so the local 127.0.0.1 host is not renamed to `localhost` (which made the rewrite look external).
  skipProxyUrlNormalize: true,
};

export default config;
