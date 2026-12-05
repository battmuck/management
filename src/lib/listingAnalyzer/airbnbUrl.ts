/**
 * Turns whatever an owner pastes into a canonical Airbnb listing link.
 *
 * Accepts links like
 *   https://www.airbnb.com/rooms/12345?check_in=...
 *   airbnb.com/rooms/plus/12345
 *   https://www.airbnb.ca/rooms/12345
 *   https://www.airbnb.com/h/some-name   (rejected: no listing id in it)
 *
 * Short share links (abnb.me, airbnb.com/slink/...) can't be read without
 * following them, so those are rejected with a message asking for the full link.
 */

export type ParsedListingUrl =
  | { ok: true; id: string; url: string }
  | { ok: false; message: string };

const SHORT_LINK_MESSAGE =
  "That looks like a short share link. Open it in your browser, then copy the full link from the address bar (it has /rooms/ in it).";
const NOT_A_LISTING_MESSAGE =
  "Paste the link to your Airbnb listing. It looks like airbnb.com/rooms/ followed by a number.";

export function parseListingUrl(input: string): ParsedListingUrl {
  const raw = (input || "").trim();
  if (!raw) return { ok: false, message: NOT_A_LISTING_MESSAGE };

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, message: NOT_A_LISTING_MESSAGE };
  }

  const host = url.hostname.toLowerCase();
  if (host === "abnb.me" || host.endsWith(".abnb.me")) {
    return { ok: false, message: SHORT_LINK_MESSAGE };
  }

  // airbnb.com, www.airbnb.com, airbnb.co.uk, fr.airbnb.ca, m.airbnb.com, ...
  const isAirbnb = /(^|\.)airbnb\.[a-z.]{2,8}$/.test(host);
  if (!isAirbnb) return { ok: false, message: NOT_A_LISTING_MESSAGE };

  if (/^\/slink\//i.test(url.pathname)) {
    return { ok: false, message: SHORT_LINK_MESSAGE };
  }

  const match = url.pathname.match(/^\/rooms\/(?:plus\/|luxury\/)?(\d{3,25})(?:\/|$)/i);
  if (!match) return { ok: false, message: NOT_A_LISTING_MESSAGE };

  const id = match[1];
  return { ok: true, id, url: `https://www.airbnb.com/rooms/${id}` };
}
