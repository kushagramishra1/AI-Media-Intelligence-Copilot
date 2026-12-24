const vercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
const origin = vercel
  ? ""
  : process.env.API_ORIGIN?.trim() || "http://127.0.0.1:8000";
const api = URL.canParse(origin) ? new URL(origin) : null;
const loopback =
  api &&
  /^(localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1\])$/.test(api.hostname);
const valid =
  api &&
  ["http:", "https:"].includes(api.protocol) &&
  !api.username &&
  !api.password &&
  api.pathname === "/" &&
  !api.search &&
  !api.hash;

export default {
  // Vercel expects .next, while the local demo launcher checks .suite-build.
  distDir: vercel ? ".next" : ".suite-build",
  env: {
    LOCAL_DEMO_LOGIN: String(
      !vercel && !!valid && (loopback || api.origin === "http://api:8000"),
    ),
    NEXT_PUBLIC_CLOUD: String(vercel || !!process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "",
  },
  devIndicators: false,
  experimental: { cpus: 2 },
  async rewrites() {
    if (vercel || !valid) return [];
    return [
      {
        source: "/api/:path*",
        destination: api.origin + "/api/:path*",
      },
    ];
  },
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};
