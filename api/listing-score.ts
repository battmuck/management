import { parseListingUrl } from "../src/lib/listingAnalyzer/airbnbUrl";
import { buildResult } from "../src/lib/listingAnalyzer/score";
import type { ListingData, ScoreResponse } from "../src/lib/listingAnalyzer/types";
import { assessListing } from "./_lib/assess";
import { clientIp, json, rateLimited, sameOrigin } from "./_lib/http";
import { verify } from "./_lib/signing";

/**
 * POST /api/listing-score
 *   { listing, signature }   a listing from /api/listing-lookup
 *   { owner: {...} }         the fallback: what the owner typed in (no photos)
 * Returns the scores for all five categories.
 */

interface OwnerInput {
  url?: unknown;
  title?: unknown;
  description?: unknown;
  rating?: unknown;
  reviewsCount?: unknown;
  guestFavorite?: unknown;
  superhost?: unknown;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const numOrNull = (v: unknown, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const boolOrNull = (v: unknown) => (typeof v === "boolean" ? v : null);

function ownerListing(o: OwnerInput): ListingData | null {
  const parsed = parseListingUrl(typeof o.url === "string" ? o.url : "");
  if (!parsed.ok) return null;
  const title = text(o.title, 200);
  const description = text(o.description, 6000);
  if (!title && !description) return null;
  return {
    id: parsed.id,
    url: parsed.url,
    title,
    description,
    photos: [],
    rating: numOrNull(o.rating, 1, 5),
    reviewsCount: numOrNull(o.reviewsCount, 0, 100000),
    guestFavorite: boolOrNull(o.guestFavorite),
    superhost: boolOrNull(o.superhost),
    hostName: null,
    hostReviewCount: null,
    hostYears: null,
    hostAbout: null,
    amenitiesCount: null,
    propertyType: null,
    personCapacity: null,
    location: null,
    source: "owner",
  };
}

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, reason: "forbidden", message: "Forbidden" }, 403);

  if (rateLimited(`score:${clientIp(request)}`, 6, 10 * 60 * 1000)) {
    return json(
      { ok: false, reason: "rate_limited", message: "That's a lot of listings in a short time. Give it a few minutes and try again." } satisfies ScoreResponse,
      429,
    );
  }

  let body: { listing?: unknown; signature?: unknown; owner?: OwnerInput } = {};
  try {
    body = await request.json();
  } catch {
    /* handled below */
  }

  let listing: ListingData | null = null;
  if (body.listing && verify(body.listing, body.signature)) {
    listing = body.listing as ListingData;
  } else if (body.owner) {
    listing = ownerListing(body.owner);
  }
  if (!listing) {
    return json({ ok: false, reason: "bad_request", message: "Something went wrong. Please paste your listing link again." } satisfies ScoreResponse, 400);
  }

  try {
    const ai = await assessListing(listing);
    return json({ ok: true, result: buildResult(listing, ai) } satisfies ScoreResponse);
  } catch (err) {
    console.error("listing-score failed", listing.id, (err as Error).message);
    return json(
      { ok: false, reason: "score_failed", message: "We couldn't finish scoring your listing. Please try again in a minute." } satisfies ScoreResponse,
      502,
    );
  }
}
