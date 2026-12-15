import type { ListingData, ListingPhoto } from "./types";

/**
 * Maps one item from Apify's "Airbnb Rooms URLs Scraper" (tri_angle) into
 * ListingData.
 *
 * Apify documents only part of this actor's output, so every field is read
 * defensively from the names it is known or likely to use. Anything that
 * can't be found comes back as null and the scorer treats it as unknown
 * rather than as a bad score. Check a real run against this after setup
 * (see docs/listing-analyzer.md).
 */

type AnyRecord = Record<string, unknown>;

const isRecord = (v: unknown): v is AnyRecord =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;

const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const firstStr = (...vals: unknown[]) => {
  for (const v of vals) {
    const s = str(v);
    if (s) return s;
  }
  return null;
};

const firstNum = (...vals: unknown[]) => {
  for (const v of vals) {
    const n = num(v);
    if (n !== null) return n;
  }
  return null;
};

export const stripHtml = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Text of a highlight, whether it is a string or {title, subtitle}. */
const highlightText = (h: unknown): string => {
  if (typeof h === "string") return h;
  if (isRecord(h)) return [h.title, h.subtitle].filter((x) => typeof x === "string").join(" ");
  return "";
};

const highlightType = (h: unknown): string =>
  isRecord(h) && typeof h.type === "string" ? h.type : "";

function readPhotos(item: AnyRecord): ListingPhoto[] {
  const list = (Array.isArray(item.images) && item.images) ||
    (Array.isArray(item.photos) && item.photos) ||
    [];
  const photos: ListingPhoto[] = [];
  const seen = new Set<string>();
  for (const p of list) {
    let url: string | null = null;
    let caption: string | null = null;
    if (typeof p === "string") {
      url = p;
    } else if (isRecord(p)) {
      url = firstStr(p.imageUrl, p.url, p.picture, p.baseUrl, p.large, p.src);
      caption = firstStr(p.caption, p.title, p.accessibilityLabel, p.alt);
    }
    if (url && /^https:\/\//i.test(url) && !seen.has(url)) {
      seen.add(url);
      photos.push({ url, caption });
    }
  }
  const thumb = str(item.thumbnail);
  if (photos.length === 0 && thumb) photos.push({ url: thumb, caption: null });
  return photos;
}

function countAmenities(item: AnyRecord): number | null {
  const a = item.amenities;
  if (!Array.isArray(a)) return null;
  let count = 0;
  for (const group of a) {
    if (typeof group === "string") {
      count++;
    } else if (isRecord(group) && Array.isArray(group.values)) {
      for (const v of group.values) {
        if (isRecord(v) && v.available === false) continue;
        count++;
      }
    } else if (isRecord(group) && group.available !== false) {
      count++;
    }
  }
  return count;
}

function readHostNumbers(host: AnyRecord | null) {
  if (!host) return { reviews: null as number | null, years: null as number | null };
  let reviews = firstNum(
    host.reviewsCount,
    host.numberOfReviews,
    host.totalReviews,
    host.reviewCount,
    host.ratingCount,
  );
  let years = firstNum(host.yearsHosting, host.hostingYears);

  const texts = (Array.isArray(host.highlights) ? host.highlights : []).map(highlightText);
  for (const t of texts) {
    if (reviews === null) {
      const m = t.match(/([\d,]+)\s+reviews?/i);
      if (m) reviews = Number(m[1].replace(/,/g, ""));
    }
    if (years === null) {
      const m = t.match(/(\d+)\s+years?\s+hosting/i);
      if (m) years = Number(m[1]);
      else if (/months?\s+hosting/i.test(t)) years = 0;
    }
  }
  return { reviews, years };
}

export function normalizeApifyItem(raw: unknown, fallbackId: string, fallbackUrl: string): ListingData {
  const item: AnyRecord = isRecord(raw) ? raw : {};
  const rating = isRecord(item.rating) ? item.rating : null;
  const host = isRecord(item.host) ? item.host : null;
  const highlights = Array.isArray(item.highlights) ? item.highlights : [];

  const description =
    firstStr(item.description) ??
    (str(item.htmlDescription) ? stripHtml(String(item.htmlDescription)) : null) ??
    "";

  const guestFavorite =
    highlights.some(
      (h) => highlightType(h) === "LISTING_GUEST_FAVORITE" || /guest favou?rite/i.test(highlightText(h)),
    ) || item.isGuestFavorite === true || item.guestFavorite === true
      ? true
      : highlights.length > 0 || "isGuestFavorite" in item
        ? false
        : null;

  const superhostFlag =
    typeof host?.isSuperHost === "boolean"
      ? host.isSuperHost
      : typeof host?.isSuperhost === "boolean"
        ? host.isSuperhost
        : typeof item.isSuperhost === "boolean"
          ? item.isSuperhost
          : null;
  const superhost =
    superhostFlag ??
    (highlights.some((h) => highlightType(h) === "LISTING_SUPER_HOST" || /is a superhost/i.test(highlightText(h)))
      ? true
      : highlights.length > 0
        ? false
        : null);

  const { reviews: hostReviewCount, years: hostYears } = readHostNumbers(host);

  return {
    id: firstStr(item.id, item.roomId) ?? fallbackId,
    url: fallbackUrl,
    title: firstStr(item.title, item.name, item.seoTitle) ?? "",
    description,
    photos: readPhotos(item),
    rating: firstNum(rating?.guestSatisfaction, rating?.overall, item.stars, typeof item.rating === "number" ? item.rating : null),
    reviewsCount: firstNum(rating?.reviewsCount, item.reviewsCount, item.numberOfReviews, item.visibleReviewCount),
    guestFavorite,
    superhost,
    hostName: firstStr(host?.name, host?.firstName),
    hostReviewCount,
    hostYears,
    hostAbout: firstStr(host?.about, host?.description),
    amenitiesCount: countAmenities(item),
    propertyType: firstStr(item.propertyType, item.roomType),
    personCapacity: firstNum(item.personCapacity, item.guests, item.maxGuests),
    location: firstStr(item.location, item.city, isRecord(item.locationSubtitle) ? null : item.locationSubtitle),
    source: "lookup",
  };
}
