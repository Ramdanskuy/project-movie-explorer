import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
