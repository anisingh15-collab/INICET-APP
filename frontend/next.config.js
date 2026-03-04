/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  // Transpile Firebase and its dependencies
  transpilePackages: ['firebase', '@firebase/auth', 'undici'],
  webpack: (config, { isServer }) => {
    // Fixes for Firebase Auth on client side
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
      };
    }
    return config;
  },
};

module.exports = nextConfig;
