import type { NextConfig } from "next";

// Cheap browser-side hardening: no framing (clickjacking), no MIME sniffing, no referrer leaks, no unused device APIs.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

// Exam logos live in a public Supabase Storage bucket. They are served through Next's image optimizer (resized to what
// the card shows, WebP, cached for a month) instead of straight from the bucket, whose files are 256px PNGs sent with
// "no-cache". Replacing a logo under the same file name can take up to the cache time to show: use a new file name.
const LOGO_PATH = "/storage/v1/object/public/exam-logos/**";
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      ...(supabaseHost
        ? [{ protocol: supabaseHost.protocol.replace(":", "") as "http" | "https", hostname: supabaseHost.hostname, port: supabaseHost.port, pathname: LOGO_PATH }]
        : []),
      // Local development: the local database points its logos at the hosted bucket (no local Storage service).
      ...(process.env.NODE_ENV === "production" ? [] : [{ protocol: "https" as const, hostname: "**.supabase.co", pathname: LOGO_PATH }]),
    ],
    qualities: [70],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The service worker file must never be served from a cache, or an update would not reach people.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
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
