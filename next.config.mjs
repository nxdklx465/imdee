import { randomUUID } from "node:crypto";
import { productionIssues } from "./lib/environment.mjs";
const issues = productionIssues();
if (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
  issues.includes("NEXT_PUBLIC_SUPABASE_ANON_KEY")
) {
  throw Error("Invalid public Supabase key. Build aborted.");
}
export default {
  generateBuildId: async () => randomUUID(),
  // Next loads this config in multiple workers. Use the same build ID in each compiler.
  webpack(config, { buildId, dev, webpack }) {
    config.plugins.push(
      new webpack.DefinePlugin({
        __IMDEE_RELEASE__: JSON.stringify(dev ? "development" : buildId),
      }),
    );
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value:
              "geolocation=(), microphone=(), camera=(), payment=(), usb=()",
          },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
            : []),
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; connect-src 'self'",
          },
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  logging: {
    serverFunctions: false,
    incomingRequests: false,
    browserToTerminal: false,
  },
  // Leave space for multipart headers above the 5 MB slip limit.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
};
