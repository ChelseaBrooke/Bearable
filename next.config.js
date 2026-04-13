/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ['tesseract.js', 'sharp'],
  },
  images: {
    remotePatterns: [],
  },
};

module.exports = nextConfig;
