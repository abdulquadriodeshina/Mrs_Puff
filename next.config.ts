import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
    ]
  },
  webpack: (config, { isServer }) => {
    config.cache = false
    // Genkit pulls in OpenTelemetry server packages that webpack can't resolve
    // in a Next.js edge/browser context. Stub them out.
    if (!isServer) {
      config.resolve = config.resolve ?? {}
      config.resolve.fallback = {
        ...config.resolve.fallback,
        '@opentelemetry/exporter-jaeger': false,
      }
    }
    config.plugins = config.plugins ?? []
    config.plugins.push(
      new (require('webpack').IgnorePlugin)({
        resourceRegExp: /^@opentelemetry\/exporter-jaeger$/,
      }),
    )
    return config
  },
  serverExternalPackages: ['genkit', '@genkit-ai/googleai', '@genkit-ai/core'],
}

export default nextConfig
