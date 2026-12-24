const vercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
const origin = process.env.API_ORIGIN?.trim() || (vercel ? "" : "http://127.0.0.1:8000");
if (!URL.canParse(origin)) {
  throw new Error("Set API_ORIGIN to the backend origin, without /api.");
}
const api = new URL(origin);
const loopback = /^(localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1\])$/.test(api.hostname);
if (
  !["http:", "https:"].includes(api.protocol) ||
  api.username || api.password || api.pathname !== "/" || api.search || api.hash ||
  (vercel && (api.protocol !== "https:" || loopback))
) {
  throw new Error("API_ORIGIN must be a bare origin. Vercel requires a remote HTTPS backend.");
}

export default {
  // Vercel expects .next, while the local demo launcher checks .suite-build.
  distDir: vercel ? ".next" : ".suite-build",
  env: {
    LOCAL_DEMO_LOGIN: String(!vercel && (loopback || api.origin === "http://api:8000")),
  },
  devIndicators: false,
  experimental: { cpus: 2 },
  async rewrites() {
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
