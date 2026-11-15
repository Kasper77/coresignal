import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  transpilePackages: ['@coresignal/domain', '@coresignal/database'],
};

export default nextConfig;
