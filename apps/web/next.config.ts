import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@stoker/ui",
    "@stoker/contracts",
    "@stoker/domain",
    "@stoker/db",
    "@stoker/field-sync",
    "@stoker/simulator",
  ],
  // Do not advertise the framework in response headers.
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Baseline security headers on every route. No Content-Security-Policy:
  // the demo relies on inline styles/scripts and data-URL photos, so a CSP
  // strict enough to matter would break it; add one deliberately (starting
  // report-only) if this ever leaves demo use. SAMEORIGIN framing keeps
  // same-origin embedding working while blocking cross-site clickjacking.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
