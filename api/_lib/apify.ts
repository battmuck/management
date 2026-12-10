import { normalizeApifyItem } from "../../src/lib/listingAnalyzer/normalize";
import type { ListingData } from "../../src/lib/listingAnalyzer/types";

/**
 * Reads one Airbnb listing through Apify's "Airbnb Rooms URLs Scraper"
 * (https://apify.com/tri_angle/airbnb-rooms-urls-scraper). Apify does the
 * reading; this site never fetches Airbnb pages itself.
 *
 * Needs APIFY_TOKEN. APIFY_ACTOR_ID can point at another actor with the
 * same input, for example if this one stops working.
 */
const DEFAULT_ACTOR = "tri_angle~airbnb-rooms-urls-scraper";

export class LookupError extends Error {}

export async function lookupListing(id: string, url: string, timeoutSecs = 45): Promise<ListingData> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new LookupError("APIFY_TOKEN is not set");

  const actor = (process.env.APIFY_ACTOR_ID || DEFAULT_ACTOR).replace("/", "~");
  const endpoint =
    `https://api.apify.com/v2/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items` +
    `?timeout=${timeoutSecs}&format=json&clean=true`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), (timeoutSecs + 5) * 1000);
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        startUrls: [{ url }],
        locale: "en-US",
        currency: "USD",
      }),
      signal: controller.signal,
    });
  } catch (err) {
    throw new LookupError(`Apify request failed: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new LookupError(`Apify returned ${res.status}`);
  }
  const items = (await res.json()) as unknown;
  if (!Array.isArray(items) || items.length === 0) {
    throw new LookupError("Apify returned no listing");
  }

  const listing = normalizeApifyItem(items[0], id, url);
  if (!listing.title && listing.photos.length === 0) {
    throw new LookupError("Apify result had no title or photos");
  }
  return listing;
}
