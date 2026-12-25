import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "etbdmiauzlmxywfgfukd.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/product-media/**",
        search: "",
      },
    ],
  },
};

export default nextConfig;
