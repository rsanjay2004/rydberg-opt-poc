import type { NextConfig } from "next";

// Fully static site: every number comes from JSON committed in src/data and
// public/data, so no server runtime is needed. Works on Vercel as-is.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
