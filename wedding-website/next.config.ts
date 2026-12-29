import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dear Naija Bride masterclass page, served as static files from public/dearnaijabride
  async rewrites() {
    return [
      { source: "/dearnaijabride", destination: "/dearnaijabride/index.html" },
      { source: "/dearnaijabride/thank-you", destination: "/dearnaijabride/thank-you.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/dearnaijabride/thank-you",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com", // Your existing real images
      },
      {
        protocol: "https",
        hostname: "**", // Temporarily allows all other secure images
      },
      {
        protocol: "http",
        hostname: "**", // Allows the AI-generated placeholder images
      },
    ],
  },
};

export default nextConfig;
