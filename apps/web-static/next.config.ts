import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  experimental: {
    // Keep static-export worker processes bounded when reading Supabase.
    cpus: 2,
  },
  transpilePackages: ['@coresignal/domain', '@coresignal/database'],
};

export default nextConfig;
