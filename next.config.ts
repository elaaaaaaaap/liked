import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The embedded local-dev database ships WebAssembly that shouldn't be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
