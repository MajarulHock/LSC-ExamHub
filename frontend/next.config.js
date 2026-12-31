const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load ONLY the single unified root .env file and expand ${VAR} references
const rootEnvPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v === 'string' && v.includes('${')) {
    process.env[k] = v.replace(/\$\{([A-Z0-9_]+)\}/g, (_, ref) => process.env[ref] || '');
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME || process.env.APP_NAME || 'LSC ExamHub',
    NEXT_PUBLIC_ORG_NAME: process.env.NEXT_PUBLIC_ORG_NAME || 'Learn Study Center',
    NEXT_PUBLIC_ORG_MOTTO:
      process.env.NEXT_PUBLIC_ORG_MOTTO || 'Your education is an investment in yourself and your future',
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=(self)' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
        ],
      },
    ];
  },
  async rewrites() {
    const apiEnv = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
    const backendOrigin = apiEnv.replace(/\/api\/v\d+\/?$/, '').replace(/\/+$/, '') || 'http://localhost:5000';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendOrigin}/api/v1/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendOrigin}/uploads/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
