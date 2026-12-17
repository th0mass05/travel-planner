import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Load only the icons we use instead of Phosphor's full set
  experimental: { optimizePackageImports: ["@phosphor-icons/react"] },
};

export default nextConfig;
