/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https:",
      'frame-src https://challenges.cloudflare.com',
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "worker-src 'self' blob:",
      "object-src 'none'",
    ].join('; '),
  },
];

const nextConfig = {
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        // HTML halaman tidak boleh basi di browser: HTML lama menunjuk
        // chunk rilis sebelumnya yang sudah tidak ada sesudah deploy, dan
        // halaman jatuh jadi "Application error". private: HTML bisa
        // memuat sesi, shared cache tidak boleh menyimpannya. Scope
        // halaman saja: chunk immutable Next, aset public berekstensi,
        // dan API tidak ikut aturan ini.
        source:
          '/((?!_next/|api/|.*\\.(?:png|jpe?g|gif|bmp|tiff?|svg|webp|avif|ico|cur|mp4|webm|mov|mp3|wav|ogg|pdf|zip|gz|wasm|map|txt|xml|webmanifest|woff2?|ttf|otf|eot|css|js|mjs|json)$).*)',
        headers: [
          { key: 'Cache-Control', value: 'private, no-cache, must-revalidate' },
        ],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  experimental: {
    esmExternals: 'loose',
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Keep the server-only Google AI SDK out of client bundles
      config.resolve.alias['@google/genai'] = false;
      // pdf.js references the Node-only `canvas` package; the browser never needs it
      config.resolve.alias['canvas'] = false;
    }

    return config;
  },
};

module.exports = nextConfig;
