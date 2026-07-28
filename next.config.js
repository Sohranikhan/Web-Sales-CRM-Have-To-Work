/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ['pg', 'socket.io', 'openai', 'resend', 'node-cron'],
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Prevent bundling Node.js-only optional deps pulled in by ws/socket.io
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        bufferutil: false,
        'utf-8-validate': false,
      };
    }
    return config;
  },
};

module.exports = nextConfig;
