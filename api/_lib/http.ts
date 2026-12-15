/** Small helpers shared by the /api functions. */

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** Rejects requests posted from other sites, so the endpoints can't be used as a free API. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin fetches from older browsers can omit it
  try {
    const o = new URL(origin).host;
    const h = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return o === h;
  } catch {
    return false;
  }
}

export const clientIp = (request: Request) =>
  (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

/**
 * Best-effort limit per IP. Serverless instances don't share memory, so this
 * only slows down someone hammering one instance. For a firm limit add a rate
 * limit rule in Vercel's firewall (see docs/listing-analyzer.md).
 */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}
