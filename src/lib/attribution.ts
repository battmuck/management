/**
 * Remembers where a visitor came from (ad tags, referrer) so the lead form can send it
 * with the submission. Without this the CRM can't say which leads came from Facebook ads.
 */
export type Attribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  /** True when the visit carried a Facebook ad click id (fbclid). */
  adClick?: boolean;
  /** Hostname of the site that sent the visitor, when it isn't ours. */
  referrerHost?: string;
  landingPath?: string;
  at?: number;
};

const KEY = "hvh_attribution";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const clean = (v: string | null | undefined) => (v || "").replace(/[\r\n]+/g, " ").trim().slice(0, 100) || undefined;

/** What one page visit says about where the visitor came from. Pure, so it is easy to test. */
export function parseVisit(search: string, referrer: string, ownHost: string, path: string, now: number): Attribution {
  const q = new URLSearchParams(search);
  let referrerHost: string | undefined;
  try {
    const h = referrer ? new URL(referrer).hostname.toLowerCase() : "";
    const own = h === ownHost || h.endsWith(".hawaiivacationhomes.com") || h === "hawaiivacationhomes.com";
    referrerHost = h && !own ? h : undefined;
  } catch {
    referrerHost = undefined;
  }
  return {
    utmSource: clean(q.get("utm_source")),
    utmMedium: clean(q.get("utm_medium")),
    utmCampaign: clean(q.get("utm_campaign")),
    utmContent: clean(q.get("utm_content")),
    adClick: q.has("fbclid") || undefined,
    referrerHost,
    landingPath: clean(path),
    at: now,
  };
}

/** True when a visit carries ad tags (as opposed to being plain direct or organic traffic). */
export const hasAdTags = (a: Attribution) => !!(a.adClick || a.utmSource || a.utmCampaign);

/**
 * The attribution to keep after a new visit. A visit with ad tags always replaces what was
 * stored (the latest ad click wins). Otherwise the stored one is kept until it is 30 days old.
 */
export function mergeVisit(stored: Attribution | null, visit: Attribution): Attribution {
  if (hasAdTags(visit)) return visit;
  if (stored && stored.at !== undefined && visit.at !== undefined && visit.at - stored.at < MAX_AGE_MS) return stored;
  return visit;
}

/** Called once when the site loads. Never throws: tracking must not break the page. */
export function captureAttribution(): void {
  try {
    const visit = parseVisit(window.location.search, document.referrer, window.location.hostname, window.location.pathname, Date.now());
    const raw = window.localStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Attribution) : null;
    window.localStorage.setItem(KEY, JSON.stringify(mergeVisit(stored, visit)));
  } catch {
    /* storage blocked: the form still works, it just sends no source */
  }
}

export function getAttribution(): Attribution | undefined {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Attribution) : undefined;
  } catch {
    return undefined;
  }
}
