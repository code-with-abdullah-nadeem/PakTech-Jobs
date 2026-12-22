import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Next 16.1 skipped test files when type-checking builds; keep it that way.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
      ],
    }, {
      // CV previews are framed by our own recruiter dashboard.
      source: "/api/upload/cv",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }],
    }];
  },
};

export default nextConfig;
