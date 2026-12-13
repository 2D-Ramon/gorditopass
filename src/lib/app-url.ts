const ALLOWED_HOSTS = new Set([
  "gorditopass.com",
  "www.gorditopass.com",
  "gorditopass.vercel.app",
  "localhost:3000",
  "127.0.0.1:3000",
]);

/** Site origin for Stripe return URLs. Prefers the host the member is actually on. */
export function appUrlFromRequest(req: Request): string {
  const raw = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (ALLOWED_HOSTS.has(raw)) {
    if (raw === "www.gorditopass.com") return "https://gorditopass.com";
    const proto =
      raw.startsWith("localhost") || raw.startsWith("127.0.0.1") ? "http" : "https";
    return `${proto}://${raw}`;
  }
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  return configured || "https://gorditopass.com";
}
