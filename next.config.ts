import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit ships .afm font metric files that must not be bundled by webpack/turbopack.
  serverExternalPackages: ["pdfkit"],
  experimental: {
    // Keeps the serverless bundle small on Vercel.
    optimizePackageImports: [],
  },
};

export default nextConfig;
