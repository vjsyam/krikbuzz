/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    const origin = process.env.API_PROXY_ORIGIN;
    return origin ? [{ source: "/api/:path*", destination: new URL("/api/:path*", origin).href }] : [];
  },
  reactStrictMode: true,
  transpilePackages: ["@krikbuzz/shared"],
};

export default nextConfig;
