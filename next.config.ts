import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  experimental: {
    serverActions: {
      // Allow the multipart boundary and action metadata around a 1 MB image.
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
