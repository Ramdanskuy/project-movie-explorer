import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Sengaja mati. Bila menyala, setiap film, serial, dan orang yang baru dikunjungi (juga oleh perayap)
  // ditulis ke cache ISR, yang jatahnya terbatas di Vercel. Prefetch parsialnya diatur di layout.tsx.
  partialPrefetching: false,
  images: {
    // TMDB sudah menyediakan beberapa ukuran, jadi tidak perlu dioptimasi ulang.
    loader: "custom",
    loaderFile: "./src/lib/image-loader.ts",
    deviceSizes: [342, 500, 780],
    imageSizes: [92, 154, 185],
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
