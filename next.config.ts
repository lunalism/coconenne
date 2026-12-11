import type { NextConfig } from 'next';

const config: NextConfig = {
  devIndicators: false,
  experimental: { authInterrupts: true },
  images: {
    // Only the workbook covers are optimized; no remote sources.
    localPatterns: [{ pathname: '/covers/**', search: '' }],
    qualities: [75],
    formats: ['image/avif', 'image/webp'],
  },
};

export default config;
