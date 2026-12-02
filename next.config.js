/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

const nextConfig = {
  reactStrictMode: false,
  ...(isProd ? { output: "export" } : {}),
  distDir: ".next",
  trailingSlash: true,
  transpilePackages: ["motion"],
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;
