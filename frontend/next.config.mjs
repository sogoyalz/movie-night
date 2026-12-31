import { fileURLToPath } from "node:url";
const frontendRoot = fileURLToPath(new URL(".", import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: frontendRoot,
  turbopack: { root: frontendRoot },
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  compress: true,
  images: { remotePatterns: [
    { protocol: "https", hostname: "image.tmdb.org", pathname: "/t/p/**" },
    { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
  ] },
  headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ];
    if (process.env.NODE_ENV === "production") headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
    // Pages get their policy in proxy.ts. Data is never a page, so it may load nothing.
    return [{ source: "/:path*", headers }, { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] }];
  },
};

export default nextConfig;
