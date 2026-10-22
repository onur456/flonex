import type { NextConfig } from "next";

const tiktokClientKey = process.env.NEXT_PUBLIC_TIKTOK_CLIENT_KEY?.trim();

const nextConfig: NextConfig = {
  transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"],
  allowedDevOrigins: ["127.0.0.1"],
  env: {
    ...(tiktokClientKey && tiktokClientKey !== "undefined"
      ? { NEXT_PUBLIC_TIKTOK_CLIENT_KEY: tiktokClientKey }
      : {}),
  },
};

export default nextConfig;
