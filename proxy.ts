import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const db = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const realtime = /^https:\/\/[a-z0-9.-]+\/?$/i.test(db)
    ? db + " " + db.replace(/^https:/i, "wss:")
    : "";
  // The LIFF SDK is bundled locally. No remote script hosts or arbitrary web sockets.
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic'" +
      (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://api.line.me https://access.line.me https://liff.line.me " +
      realtime +
      (dev ? " ws://localhost:* ws://127.0.0.1:*" : ""),
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set(
    "Cache-Control",
    "private, no-store, max-age=0, must-revalidate",
  );
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static/|_next/image|images/|icons/|sw\\.js$|manifest\\.webmanifest$).*)",
  ],
};
