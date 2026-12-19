import { createHash } from "node:crypto";

/** Fields the browser sends to /api/lead. */
/** Where the visitor came from, as the browser remembered it. Every field is optional and untrusted. */
export type LeadAttribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  adClick?: boolean;
  referrerHost?: string;
  landingPath?: string;
};

export type LeadInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  message?: string;
  smsConsent?: boolean;
  formId: string;
  formName: string;
  eventId: string;
  sourceUrl?: string;
  fbp?: string;
  fbc?: string;
  attribution?: LeadAttribution;
  /** Honeypot: real people leave this empty. */
  website?: string;
  /** Milliseconds between the form rendering and submit. */
  elapsedMs?: number;
};

export const OWNER_FORM_IDS = new Set([
  "RhDA78jWo8HwM8qSO3kN", // General
  "NIkdCb3EJxwZ7DtCplGq", // MyPerfectStays
  "JXIHFP8UKDl66myqY3K5", // Vacasa
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** US-style numbers become +1XXXXXXXXXX; anything else is passed through with a leading +. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return digits ? `+${digits}` : "";
}

/** Keeps only the known fields, as short single-line strings. */
export function cleanAttribution(raw: unknown): LeadAttribution | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const s = (k: string, max = 100) => {
    const v = typeof r[k] === "string" ? (r[k] as string).replace(/[\r\n]+/g, " ").trim().slice(0, max) : "";
    return v || undefined;
  };
  const out: LeadAttribution = {
    utmSource: s("utmSource"),
    utmMedium: s("utmMedium"),
    utmCampaign: s("utmCampaign"),
    utmContent: s("utmContent"),
    adClick: r.adClick === true ? true : undefined,
    referrerHost: s("referrerHost", 100),
    landingPath: s("landingPath", 150),
  };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}

export type ValidationResult =
  | { ok: true; lead: LeadInput }
  | { ok: false; error: string; silent?: boolean };

export function validateLead(body: unknown): ValidationResult {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const str = (k: string, max = 300) =>
    typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "";

  // Bots fill every field or submit instantly. Pretend success so they don't retry.
  if (str("website")) return { ok: false, error: "spam", silent: true };
  // The timing value is required: a request that leaves it out is not our form.
  if (typeof b.elapsedMs !== "number" || b.elapsedMs < 1500) {
    return { ok: false, error: "too fast", silent: true };
  }

  const lead: LeadInput = {
    firstName: str("firstName", 80),
    lastName: str("lastName", 80),
    phone: str("phone", 40),
    email: str("email", 200).toLowerCase(),
    message: str("message", 2000),
    smsConsent: b.smsConsent === true,
    formId: str("formId", 40),
    formName: str("formName", 120),
    eventId: str("eventId", 80),
    sourceUrl: str("sourceUrl", 500),
    fbp: str("fbp", 120),
    fbc: str("fbc", 200),
    attribution: cleanAttribution(b.attribution),
  };

  if (!lead.firstName || !lead.lastName) return { ok: false, error: "Please enter your name." };
  if (!EMAIL_RE.test(lead.email)) return { ok: false, error: "Please enter a valid email." };
  if (normalizePhone(lead.phone).length < 11) return { ok: false, error: "Please enter a valid phone number." };
  if (!OWNER_FORM_IDS.has(lead.formId)) return { ok: false, error: "Unknown form" };
  if (!lead.eventId) return { ok: false, error: "Missing event id" };
  return { ok: true, lead };
}

/** Meta Conversions API payload for one Lead. */
export function buildMetaEvent(
  lead: LeadInput,
  ctx: { ip?: string; userAgent?: string; nowSec: number },
) {
  const userData: Record<string, unknown> = {
    em: [sha256(lead.email)],
    ph: [sha256(normalizePhone(lead.phone).replace(/\D/g, ""))],
    fn: [sha256(lead.firstName.toLowerCase())],
    ln: [sha256(lead.lastName.toLowerCase())],
    country: [sha256("us")],
  };
  if (lead.fbp) userData.fbp = lead.fbp;
  if (lead.fbc) userData.fbc = lead.fbc;
  if (ctx.ip) userData.client_ip_address = ctx.ip;
  if (ctx.userAgent) userData.client_user_agent = ctx.userAgent;

  return {
    event_name: "Lead",
    event_time: ctx.nowSec,
    event_id: lead.eventId,
    event_source_url: lead.sourceUrl || undefined,
    action_source: "website",
    user_data: userData,
    custom_data: { form_id: lead.formId, form_name: lead.formName },
  };
}
