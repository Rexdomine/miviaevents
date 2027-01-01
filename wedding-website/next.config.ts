import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dear Naija Bride (The Bride Blueprint) page, served as static files from public/dearnaijabride
  async rewrites() {
    // On the Dear Naija Bride domain, the bride page is the homepage.
    const dnb = [{ type: "host" as const, value: "(www\\.)?dearnaijabride\\.com" }];
    return {
      beforeFiles: [
        { source: "/", has: dnb, destination: "/dearnaijabride/index.html" },
        { source: "/thank-you", has: dnb, destination: "/dearnaijabride/thank-you.html" },
      ],
      afterFiles: [
        { source: "/dearnaijabride", destination: "/dearnaijabride/index.html" },
        { source: "/dearnaijabride/thank-you", destination: "/dearnaijabride/thank-you.html" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/:p(dearnaijabride/thank-you|thank-you)",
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
