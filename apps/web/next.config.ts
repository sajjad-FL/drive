import type { NextConfig } from "next";
import { rootEnv } from "./lib/root-env";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@drivekhom/shared"],
  env: {
    NEXT_PUBLIC_IMAGE_ZONE: rootEnv("NEXT_PUBLIC_IMAGE_ZONE"),
    NEXT_PUBLIC_MAPBOX_TOKEN: rootEnv("NEXT_PUBLIC_MAPBOX_TOKEN"),
  },
  images: {
    loader: "custom",
    loaderFile: "./image-loader.ts",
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
