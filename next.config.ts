import type { NextConfig } from 'next';

const config: NextConfig = {
  devIndicators: false,
  experimental: { authInterrupts: true },
};

export default config;
