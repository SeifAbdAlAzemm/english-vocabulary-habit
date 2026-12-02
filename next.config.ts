import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Runtime tests use their own output directory and local Auth environment.
  distDir: process.env.VOCABULARY_RUNTIME_TEST === "1" ? ".next-compat-test" : process.env.VOCABULARY_COMPATIBILITY_BUILD === "1" ? ".next-compat-build" : process.env.VOCABULARY_HOSTED_LOCAL === "1" ? ".next-hosted-local" : ".next",
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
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
