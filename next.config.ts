import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// Phones on the same Wi-Fi open the dev server by this computer's IP. Next blocks dev assets
// for other hostnames, which leaves the page without JavaScript (no camera, no buttons).
const lanIps = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === "IPv4" && !n.internal)
  .map((n) => n!.address);

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // This computer's addresses at start-up, plus private ranges in case the Wi-Fi changes while it runs.
  allowedDevOrigins: [...lanIps, "192.168.*.*", "10.*.*.*"],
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
