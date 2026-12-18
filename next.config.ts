import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Izinkan akses dev server via IP LAN (dev saja — produksi tidak terpengaruh)
  allowedDevOrigins: ["10.127.90.79"],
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
