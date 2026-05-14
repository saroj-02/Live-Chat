import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: {
    unoptimized: true,
  },
  // Explicitly set the root to avoid workspace conflicts causing 'os error 10054'
  turbopack: {
    root: './',
  },
};

export default nextConfig;

