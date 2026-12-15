import { parseListingUrl } from "../src/lib/listingAnalyzer/airbnbUrl";
import type { ListingData, LookupResponse } from "../src/lib/listingAnalyzer/types";
import { lookupListing } from "./_lib/apify";
import { clientIp, json, rateLimited, sameOrigin } from "./_lib/http";
import { sign } from "./_lib/signing";

/**
 * POST /api/listing-lookup  { url: string }
 * Reads the listing through Apify and returns it with a signature that
 * /api/listing-score checks. On failure the page falls back to asking the
 * owner a few questions.
 */
const cache = new Map<string, { at: number; listing: ListingData }>();
const CACHE_MS = 60 * 60 * 1000;

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, reason: "forbidden", message: "Forbidden" }, 403);

  let body: { url?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    /* fall through to the url check */
  }

  const parsed = parseListingUrl(typeof body.url === "string" ? body.url : "");
  if (!parsed.ok) {
    return json({ ok: false, reason: "invalid_url", message: parsed.message } satisfies LookupResponse, 400);
  }

  const cached = cache.get(parsed.id);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return json({ ok: true, listing: cached.listing, signature: sign(cached.listing) } satisfies LookupResponse);
  }

  if (rateLimited(`lookup:${clientIp(request)}`, 6, 10 * 60 * 1000)) {
    return json(
      { ok: false, reason: "rate_limited", message: "That's a lot of listings in a short time. Give it a few minutes and try again." } satisfies LookupResponse,
      429,
    );
  }

  try {
    const listing = await lookupListing(parsed.id, parsed.url);
    cache.set(parsed.id, { at: Date.now(), listing });
    if (cache.size > 500) cache.clear();
    return json({ ok: true, listing, signature: sign(listing) } satisfies LookupResponse);
  } catch (err) {
    console.error("listing-lookup failed", parsed.id, (err as Error).message);
    return json({
      ok: false,
      reason: "lookup_failed",
      message: "We couldn't read that listing automatically right now.",
      listingUrl: parsed.url,
    } satisfies LookupResponse);
  }
}
