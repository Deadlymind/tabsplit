import type { NextConfig } from "next";

/** Everything runs in the browser, so the build is a folder of plain files (`out/`) for any static host. */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
