/**
 * Rules for one website inquiry: how it is written to the GHL contact as a note,
 * and when a submission only repeats a recent one (so nobody is alerted twice).
 * Pure functions, so they are easy to test.
 */

/** Every inquiry note starts with this, so earlier inquiries can be found again. */
export const NOTE_PREFIX = "Website inquiry";

/** A submission with the same message inside this window is a repeat. */
export const REPEAT_WINDOW_MS = 12 * 60 * 60 * 1000;

/** Matches the question on the website form. Notes written before Dec 2026 used the older label. */
const MESSAGE_LABEL = "Property Address or Message: ";
const LEGACY_MESSAGE_LABELS = ["Property or message: "];
const NONE = "(none)";

/** What one website submission contained, in the order the form asks it. */
export type Submission = {
  formName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  message?: string;
  smsConsent?: boolean;
  sourceUrl?: string;
  fbc?: string;
  attribution?: {
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmContent?: string;
    adClick?: boolean;
    referrerHost?: string;
    landingPath?: string;
  };
};

export type LeadSource = "facebook" | "google" | "referral" | "direct";

const FACEBOOK_SOURCES = ["facebook", "fb", "instagram", "ig", "meta"];
const SEARCH_HOSTS = ["google.", "bing.com", "duckduckgo.com", "yahoo.com"];

/**
 * Where a lead most likely came from. Ad tags win, then an earlier Facebook ad click
 * (the _fbc cookie lasts 90 days), then search, then any other referrer, else direct.
 */
export function leadSource(sub: Pick<Submission, "attribution" | "fbc">): LeadSource {
  const a = sub.attribution;
  const utm = (a?.utmSource || "").toLowerCase();
  if (a?.adClick || FACEBOOK_SOURCES.includes(utm) || sub.fbc) return "facebook";
  const host = (a?.referrerHost || "").toLowerCase();
  if (utm === "google" || SEARCH_HOSTS.some((h) => host.includes(h))) return "google";
  if (host) return "referral";
  return "direct";
}

/** Tag added to the contact: src-facebook, src-google, src-referral or src-direct. */
export const sourceTag = (sub: Pick<Submission, "attribution" | "fbc">) => `src-${leadSource(sub)}`;

/** The note lines describing where the lead came from. */
export function sourceLines(sub: Pick<Submission, "attribution" | "fbc">): string[] {
  const a = sub.attribution;
  const label = { facebook: "Facebook ad", google: "Google or search", referral: "Other website", direct: "Direct or unknown" }[leadSource(sub)];
  const lines = [`Lead source: ${label}`];
  if (a?.utmCampaign) lines.push(`Campaign: ${a.utmCampaign}`);
  if (a?.utmContent) lines.push(`Ad: ${a.utmContent}`);
  if (a?.utmSource || a?.utmMedium) lines.push(`UTM: ${[a?.utmSource, a?.utmMedium].filter(Boolean).join(" / ")}`);
  if (a?.adClick) lines.push("Facebook ad click id: yes (this visit)");
  else if (sub.fbc) lines.push("Facebook ad click cookie: yes (earlier visit, up to 90 days)");
  if (a?.referrerHost) lines.push(`Referrer: ${a.referrerHost}`);
  if (a?.landingPath) lines.push(`Landing page: ${a.landingPath}`);
  return lines;
}

/** "Tue, Dec 16, 2026, 10:42 AM HST". HVH works in Hawaii time. */
export function hawaiiTime(at: Date): string {
  const s = new Intl.DateTimeFormat("en-US", {
    timeZone: "Pacific/Honolulu",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
  return `${s} HST`;
}

/** Ignores case, punctuation and filler words, so "place 804" and "Place, unit #804" match. */
export function normalizeMessage(message: string | undefined): string {
  return (message || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["unit", "apt", "apartment", "number", "no", "num"].includes(w))
    .join(" ");
}

/**
 * The note added to the contact for every submission: form name, date and time (Hawaii),
 * then every question on the form with the answer given. It keeps what the owner first
 * wrote even after someone edits the contact's fields.
 */
export function inquiryNote(sub: Submission, opts: { repeat: boolean; at: Date }): string {
  const head = opts.repeat
    ? `${NOTE_PREFIX} (${sub.formName}), repeat: no new alert sent`
    : `${NOTE_PREFIX} (${sub.formName})`;
  const answer = (v: string | undefined) => v?.trim() || NONE;
  return [
    head,
    `Form: ${sub.formName}`,
    `Submitted: ${hawaiiTime(opts.at)}`,
    "",
    `First Name: ${answer(sub.firstName)}`,
    `Last Name: ${answer(sub.lastName)}`,
    `Email: ${answer(sub.email)}`,
    `Phone: ${answer(sub.phone)}`,
    `${MESSAGE_LABEL}${answer(sub.message)}`,
    `Agreed to text messages: ${sub.smsConsent ? "Yes" : "No"}`,
    ...(ownPage(sub.sourceUrl) ? [`Page: ${ownPage(sub.sourceUrl)}`] : []),
    "",
    ...sourceLines(sub),
  ].join("\n");
}

/**
 * The page the form was sent from, only when it is one of HVH's own https pages, so a
 * forged request can't plant an outside link in the CRM. Query strings are dropped.
 */
export function ownPage(sourceUrl: string | undefined): string | null {
  if (!sourceUrl) return null;
  try {
    const u = new URL(sourceUrl);
    const host = u.hostname.toLowerCase();
    const ours = host === "hawaiivacationhomes.com" || host.endsWith(".hawaiivacationhomes.com");
    return u.protocol === "https:" && ours ? `${u.origin}${u.pathname}` : null;
  } catch {
    return null;
  }
}

/**
 * The contact's "All Properties" list with this submission's property added, or null when
 * nothing changes. Earlier properties are never replaced. When the list is still empty it
 * starts from what the contact already has (the property address, or complex and unit),
 * so an owner's first property is kept when they ask about a second one.
 */
export function mergeProperties(current: string | undefined, existing: string[], entry: string | undefined): string | null {
  const clean = (v: string) => v.replace(/\s+/g, " ").trim().slice(0, 300);
  const before = (current || "").split("\n").map(clean).filter(Boolean);
  const lines = before.length ? [...before] : existing.map(clean).filter(Boolean);
  const add = clean(entry || "");
  if (add && !lines.some((l) => normalizeMessage(l) === normalizeMessage(add))) lines.push(add);
  const next = lines.join("\n");
  return next === before.join("\n") ? null : next;
}

export type GhlNote = { body?: string; dateAdded?: string };

/** The message an inquiry note recorded, or null if the note is not an inquiry note. */
export function messageFromNote(body: string | undefined): string | null {
  if (!body || !body.startsWith(NOTE_PREFIX)) return null;
  const labels = [MESSAGE_LABEL, ...LEGACY_MESSAGE_LABELS];
  for (const l of body.split("\n")) {
    const label = labels.find((x) => l.startsWith(x));
    if (label === undefined) continue;
    const msg = l.slice(label.length);
    return msg === NONE ? "" : msg;
  }
  return null;
}

/** True when an inquiry with the same message was noted inside the repeat window. */
export function isRepeat(notes: GhlNote[], message: string | undefined, now: number): boolean {
  const wanted = normalizeMessage(message);
  return notes.some((n) => {
    const recorded = messageFromNote(n.body);
    if (recorded === null) return false;
    const at = n.dateAdded ? Date.parse(n.dateAdded) : NaN;
    if (!Number.isFinite(at) || now - at > REPEAT_WINDOW_MS || at > now + 60_000) return false;
    return normalizeMessage(recorded) === wanted;
  });
}
