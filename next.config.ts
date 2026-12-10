import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The passport API (FastAPI, api/). The browser calls /api/... and Next forwards it,
  // so there is no CORS to set up. Start it with: uvicorn api.main:app --port 8000
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.PASSPORT_API_URL ?? "http://localhost:8000"}/:path*` }];
  },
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
