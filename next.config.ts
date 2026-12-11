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
};

export default config;
