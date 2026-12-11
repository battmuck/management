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

/** The phone and message to set on an existing contact, only where it has none. */
async function blankFields(token: string, contactId: string, lead: LeadInput) {
  const existing = (await ghl(`/contacts/${contactId}`, { token, method: "GET" }))?.contact || {};
  const fill: Record<string, unknown> = {};
  const phone = normalizePhone(lead.phone);
  if (!String(existing.phone || "").trim() && phone) fill.phone = phone;
  const fields: { id?: string; value?: unknown }[] = Array.isArray(existing.customFields) ? existing.customFields : [];
  const msg = fields.find((f) => f.id === MESSAGE_FIELD_ID)?.value;
  if (lead.message && !String(msg ?? "").trim()) {
    fill.customFields = [{ id: MESSAGE_FIELD_ID, field_value: lead.message }];
  }
  return fill;
}

async function saveToGhl(lead: LeadInput, quiet = false) {
  const token = env("GHL_API_TOKEN");
  const locationId = env("GHL_LOCATION_ID");

  // Never overwrite a contact we already have with unauthenticated form data.
  // Existing contacts keep their name, phone and consent; the submission is
  // recorded as a note and the workflows are re-triggered through tags.
  const lookup = (param: string) =>
    ghl(`/contacts/search/duplicate?locationId=${encodeURIComponent(locationId)}&${param}`, { token, method: "GET" });
  // Match by email, then by phone: GHL refuses to create a second contact with a phone it
  // already has, so a remarketed owner using a different email would otherwise be lost.
  // If a lookup fails we throw (502 to the visitor) rather than risk creating a duplicate.
  let contactId: string | undefined = (await lookup(`email=${encodeURIComponent(lead.email)}`))?.contact?.id;
  const phone = normalizePhone(lead.phone);
  if (!contactId && phone) contactId = (await lookup(`number=${encodeURIComponent(phone)}`))?.contact?.id;

  if (contactId && quiet) return contactId; // over the cap: write nothing more for an existing contact
  if (contactId) {
    await ghl(`/contacts/${contactId}/notes`, {
      token,
      method: "POST",
      body: JSON.stringify({
        body: `Website form (${lead.formName}) submitted again. Name given: ${lead.firstName} ${lead.lastName}. Email given: ${lead.email}. Phone given: ${lead.phone}. Message: ${lead.message || "(none)"}. SMS consent box checked: ${lead.smsConsent ? "yes" : "no"}.`,
      }),
    });
    await ghl(`/contacts/${contactId}/tags`, {
      token,
      method: "POST",
      body: JSON.stringify({ tags: [OWNER_TAG] }),
    });
    // Fill blanks only: an existing phone or message is never overwritten. Without this,
    // remarketed contacts with no phone on file showed a blank phone in the Slack alert.
    // Best effort: the note above already holds everything, so this step must never lose the lead.
    try {
      const fill = await blankFields(token, contactId, lead);
      if (Object.keys(fill).length) {
        await ghl(`/contacts/${contactId}`, { token, method: "PUT", body: JSON.stringify(fill) });
      }
    } catch (err) {
      console.error("lead: filling blank fields failed (lead still saved)", err);
    }
  } else {
    const tags = [OWNER_TAG];
    if (lead.smsConsent) tags.push("sms consent");
    const created = await ghl("/contacts/", {
      token,
      method: "POST",
      body: JSON.stringify({
        locationId,
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: normalizePhone(lead.phone),
        source: lead.formName,
        tags,
        customFields: lead.message ? [{ id: MESSAGE_FIELD_ID, field_value: lead.message }] : [],
      }),
    });
    contactId = created?.contact?.id;
  }
  if (!contactId) throw new Error("GHL returned no contact id");

  if (quiet) return contactId;

  const submitTag = SUBMIT_TAGS[lead.formId];
  if (!submitTag) throw new Error(`No submit tag for form ${lead.formId}`);

  // Remove then re-add so the "tag added" workflows run on every submission.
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
  return contactId;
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
  const quiet = rateLimited(`e:${result.lead.email}`, Date.now(), 10);

  // The lead matters most: save it first. Meta failing must never lose a lead.
  let contactId: string | undefined;
  try {
    contactId = await saveToGhl(result.lead, quiet);
  } catch (err) {
    console.error("lead: GHL save failed", err);
    return res.status(502).json({ ok: false, error: "We couldn't send that. Please call us at 808-495-0907." });
  }
  if (quiet) return res.status(200).json({ ok: true });
  try {
    await sendMetaLead(result.lead, req);
  } catch (err) {
    console.error("lead: Meta CAPI failed", err);
  }
  return res.status(200).json({ ok: true });
}
