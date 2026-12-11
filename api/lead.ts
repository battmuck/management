/** Minimal shapes of the Vercel request and response, so no extra dependency is needed. */
type VercelRequest = {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};
type VercelResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): { json(body: unknown): unknown };
};
import { buildMetaEvent, normalizePhone, validateLead, type LeadInput } from "./_lib/lead.js";

const GHL = "https://services.leadconnectorhq.com";
const GHL_VERSION = "2021-07-28";
/** GHL custom field that holds the visitor's message (used by the Slack alert). */
const MESSAGE_FIELD_ID = "BC1eEjuKOYx3Iy4dcVEc";
const OWNER_TAG = "owner lead";
/** Added on every submission, one per form. The Slack alert and email workflows trigger on these. */
const SUBMIT_TAGS: Record<string, string> = {
  RhDA78jWo8HwM8qSO3kN: "lead-form-general",
  NIkdCb3EJxwZ7DtCplGq: "lead-form-myperfectstays",
  JXIHFP8UKDl66myqY3K5: "lead-form-vacasa",
};

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

async function ghl(path: string, init: RequestInit & { token: string }) {
  const { token, ...rest } = init;
  const res = await fetch(`${GHL}${path}`, {
    ...rest,
    headers: {
      Authorization: `Bearer ${token}`,
      Version: GHL_VERSION,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(rest.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GHL ${path} ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

/** Best-effort per-instance limiter. Real protection needs Turnstile or a shared store. */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, now = Date.now(), max = 5, windowMs = 10 * 60_000): boolean {
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}

/**
 * One "create or update" call: GHL matches the contact by email or phone using the
 * location's own duplicate settings, so we never create duplicates or fail on them.
 * The latest form submission updates the contact (standard CRM behaviour).
 * Returns the contact id and whether it is over the per-contact workflow cap.
 */
async function saveToGhl(lead: LeadInput, quietEmail: boolean) {
  // Over the per-email cap: write nothing at all, so repeat abuse can't keep changing a contact.
  if (quietEmail) return { contactId: undefined, quiet: true };

  const token = env("GHL_API_TOKEN");
  const locationId = env("GHL_LOCATION_ID");

  const upserted = await ghl("/contacts/upsert", {
    token,
    method: "POST",
    body: JSON.stringify({
      locationId,
      firstName: lead.firstName,
      lastName: lead.lastName,
      email: lead.email,
      phone: normalizePhone(lead.phone),
      source: lead.formName,
      // Only send the message when there is one, so an empty box never clears an earlier message.
      ...(lead.message ? { customFields: [{ id: MESSAGE_FIELD_ID, field_value: lead.message }] } : {}),
    }),
  });
  const contactId: string | undefined = upserted?.contact?.id;
  if (!contactId) throw new Error("GHL returned no contact id");

  // Over a cap the lead is still saved (a real lead is never dropped), but workflows and Meta are skipped.
  // Capped per contact too, since one contact can be reached by many emails or phones.
  const quiet = rateLimited(`c:${contactId}`, Date.now(), 10);
  if (quiet) return { contactId, quiet };

  const submitTag = SUBMIT_TAGS[lead.formId];
  if (!submitTag) throw new Error(`No submit tag for form ${lead.formId}`);

  // Tags are added (never replaced), so existing tags on the contact stay.
  const tags = [OWNER_TAG];
  if (lead.smsConsent) tags.push("sms consent");
  await ghl(`/contacts/${contactId}/tags`, { token, method: "POST", body: JSON.stringify({ tags }) });

  // Remove then re-add so the "tag added" workflows (Slack alert, emails) run on every submission.
  await ghl(`/contacts/${contactId}/tags`, {
    token,
    method: "DELETE",
    body: JSON.stringify({ tags: [submitTag] }),
  }).catch(() => undefined);
  await ghl(`/contacts/${contactId}/tags`, {
    token,
    method: "POST",
    body: JSON.stringify({ tags: [submitTag] }),
  });
  return { contactId, quiet };
}

/** Slack treats & < > as markup; escape them so form text can't ping channels or fake links. */
function slackEscape(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Backup when GHL fails: post the whole lead to Slack so a person always sees it. */
async function sendSlackFallback(lead: LeadInput, reason: string) {
  const url = env("SLACK_LEAD_FALLBACK_URL");
  const lines = [
    `*Website lead could not be saved to GHL. Please add it by hand.*`,
    `Form: ${lead.formName}`,
    `Name: ${lead.firstName} ${lead.lastName}`,
    `Phone: ${lead.phone}`,
    `Email: ${lead.email}`,
    `Property or message: ${lead.message || "(none)"}`,
    `SMS consent box checked: ${lead.smsConsent ? "yes" : "no"}`,
    `GHL error: ${reason.slice(0, 200)}`,
  ].map(slackEscape);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: lines.join("\n") }),
  });
  if (!res.ok) throw new Error(`Slack fallback ${res.status}`);
}

/** Vercel sets these itself; the client can't forge them (unlike the first x-forwarded-for entry). */
function clientIp(req: VercelRequest): string {
  const h = (name: string) => {
    const v = req.headers[name];
    return (Array.isArray(v) ? v[0] : v)?.split(",")[0]?.trim();
  };
  return h("x-real-ip") || h("x-vercel-forwarded-for") || "unknown";
}

async function sendMetaLead(lead: LeadInput, req: VercelRequest) {
  const pixelId = env("META_PIXEL_ID");
  const token = env("META_CAPI_ACCESS_TOKEN");
  const ip = clientIp(req);
  const event = buildMetaEvent(lead, {
    ip: ip === "unknown" ? undefined : ip,
    userAgent: req.headers["user-agent"] as string | undefined,
    nowSec: Math.floor(Date.now() / 1000),
  });
  const body: Record<string, unknown> = { data: [event] };
  if (process.env.META_TEST_EVENT_CODE) body.test_event_code = process.env.META_TEST_EVENT_CODE;

  const res = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Meta CAPI ${res.status}: ${text.slice(0, 300)}`);
  // Meta answers 200 even for a wrong test code, so log what it says it received (no personal data).
  let received: unknown;
  let trace: unknown;
  try {
    const j = JSON.parse(text);
    received = j.events_received;
    trace = j.fbtrace_id;
  } catch {
    /* not JSON */
  }
  console.info("lead: Meta CAPI ok", { received, trace, testCodeLength: process.env.META_TEST_EVENT_CODE?.length ?? 0, eventId: lead.eventId });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false });
  }
  const ip = clientIp(req);
  if (rateLimited(ip)) return res.status(429).json({ ok: false, error: "Too many requests. Please try again later." });

  const result = validateLead(req.body);
  // Hard limit per email+IP: it can only block the sender's own connection.
  if (result.ok && rateLimited(`e:${result.lead.email}:${ip}`, Date.now(), 3)) {
    return res.status(429).json({ ok: false, error: "Too many requests. Please try again later." });
  }
  if (!result.ok) {
    if (result.silent) return res.status(200).json({ ok: true });
    return res.status(400).json({ ok: false, error: result.error });
  }

  // Looser per-email cap across all IPs. Anyone can fill it for someone else's address,
  // so going over it never rejects: the lead is still saved, but workflows, Slack and
  // Meta are not triggered again.
  const quietEmail = rateLimited(`e:${result.lead.email}`, Date.now(), 10);

  // The lead matters most. If GHL fails for any reason, the lead goes to Slack instead
  // and the visitor still sees success. Only when both fail do we show an error.
  let quiet = quietEmail;
  try {
    quiet = (await saveToGhl(result.lead, quietEmail)).quiet;
  } catch (err) {
    console.error("lead: GHL save failed", err);
    try {
      await sendSlackFallback(result.lead, err instanceof Error ? err.message : String(err));
    } catch (slackErr) {
      console.error("lead: Slack fallback failed too", slackErr);
      return res.status(502).json({ ok: false, error: "We couldn't send that. Please call us at 808-495-0907." });
    }
  }
  if (quiet) return res.status(200).json({ ok: true });
  try {
    await sendMetaLead(result.lead, req);
  } catch (err) {
    console.error("lead: Meta CAPI failed", err);
  }
  return res.status(200).json({ ok: true });
}
