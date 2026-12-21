import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  experimental: {
    // Proxy must forward the complete multipart request to the Server Action.
    proxyClientMaxBodySize: "30mb",
    serverActions: {
      // Allow a 25 MiB materials file plus multipart form overhead.
      bodySizeLimit: "27mb",
    },
  },
};

export default nextConfig;
