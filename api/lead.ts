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
import { inquiryNote, isRepeat, mergeProperties, sourceTag, type GhlNote } from "./_lib/inquiry.js";
import { waitUntil } from "@vercel/functions";

const GHL = "https://services.leadconnectorhq.com";
const GHL_VERSION = "2021-07-28";
/** GHL custom field that holds the visitor's message (used by the Slack alert). */
const MESSAGE_FIELD_ID = "BC1eEjuKOYx3Iy4dcVEc";
/** Property Info fields. "All Properties" is multi-line and only ever added to, so a second property never replaces the first. */
const ALL_PROPERTIES_FIELD_ID = "hKySiWQvnvtwIbzcnVRP";
const PROPERTY_ADDRESS_FIELD_ID = "kojNmJCs7hjGQJ9Y80Kg";
const CONDO_COMPLEX_FIELD_ID = "wwvvoJDxAaVhoqjbZqB6";
const UNIT_NUMBER_FIELD_ID = "UeK47LG3BD5v4wuFHF5j";
const OWNER_TAG = "owner lead";
/**
 * Re-added on every new inquiry. Only the "Inbound Owner Inquiry" workflow listens to it
 * (Slack alert, confirmation email). Josh's task is made here, in createJoshTask. The old per-form tags
 * (lead-form-general and so on) are no longer added, so their old workflows stay quiet.
 */
const INQUIRY_TAG = "inbound-inquiry";
/** Owner Sales Pipeline, its "New Lead" stage, and Josh, who owns owner inquiries. */
const OWNER_SALES_PIPELINE_ID = "S6xaPv3uaaVYb11Er3XN";
const NEW_LEAD_STAGE_ID = "3a19c563-0cac-4b0f-b8c6-8b10f52179c6";
const JOSH_USER_ID = "IW3NKWYf2sNQLir9n1YH";
const OPPORTUNITY_VALUE = 700;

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
  const quiet = rateLimited(`c:${contactId}`, Date.now(), 10) || quietEmail;
  if (quiet) return { contactId, quiet };

  // Same message as an inquiry in the last 12 hours (a double click, a retry): note it, alert nobody.
  // If the notes can't be read, treat it as new: a duplicate alert is better than a missed lead.
  const now = new Date();
  const repeat = await recentNotes(token, contactId)
    .then((notes) => isRepeat(notes, lead.message, now.getTime()))
    .catch((err) => {
      console.error("lead: could not read notes", err);
      return false;
    });
  await ghl(`/contacts/${contactId}/notes`, {
    token,
    method: "POST",
    body: JSON.stringify({ body: inquiryNote(lead, { repeat, at: now }) }),
  }).catch((err) => console.error("lead: could not add note", err));
  await addToAllProperties(token, contactId, lead.message).catch((err) =>
    console.error("lead: could not update All Properties", err),
  );
  if (repeat) return { contactId, quiet: true };

  // Tags are added (never replaced), so existing tags on the contact stay.
  const tags = [OWNER_TAG, sourceTag(lead)];
  // Consent is only recorded on contacts this form created; an existing contact's consent is left as is.
  if (lead.smsConsent && upserted?.new === true) tags.push("sms consent");
  await ghl(`/contacts/${contactId}/tags`, { token, method: "POST", body: JSON.stringify({ tags }) });

  // Remove then re-add so the inquiry workflow (Slack alert, confirmation email) runs on every new inquiry.
  await ghl(`/contacts/${contactId}/tags`, {
    token,
    method: "DELETE",
    body: JSON.stringify({ tags: [INQUIRY_TAG] }),
  }).catch(() => undefined);
  await ghl(`/contacts/${contactId}/tags`, {
    token,
    method: "POST",
    body: JSON.stringify({ tags: [INQUIRY_TAG] }),
  });

  await createJoshTask(token, contactId, lead, now).catch((err) =>
    console.error("lead: could not create the task for Josh", err),
  );

  // The opportunity is settled after the visitor already has their answer: when "owner lead" is new
  // to the contact, the old "Owner Lead > Create Opportunity" workflow makes (and later touches) the
  // opportunity itself, so Josh is assigned only once it has finished.
  const hadOwnerTag = Array.isArray(upserted?.contact?.tags)
    && upserted.contact.tags.some((t: unknown) => String(t).toLowerCase() === OWNER_TAG);
  const opportunity = () =>
    (hadOwnerTag
      ? ensureOpportunity(token, locationId, contactId, lead)
      : assignAfterWorkflow(token, locationId, contactId, lead)
    ).catch((err) => console.error("lead: could not create or reopen the Owner Sales opportunity", err));
  return { contactId, quiet, opportunity };
}

type CustomFieldValue = { id?: string; value?: unknown };

/** Adds what the owner typed in the property box to the contact's "All Properties" list (never replacing it). */
async function addToAllProperties(token: string, contactId: string, entry: string | undefined) {
  if (!entry?.trim()) return;
  const data = await ghl(`/contacts/${contactId}`, { token, method: "GET" });
  const fields: CustomFieldValue[] = Array.isArray(data?.contact?.customFields) ? data.contact.customFields : [];
  const value = (id: string) => {
    const v = fields.find((f) => f.id === id)?.value;
    return typeof v === "string" ? v.trim() : "";
  };
  const address = value(PROPERTY_ADDRESS_FIELD_ID);
  const complexUnit = [value(CONDO_COMPLEX_FIELD_ID), value(UNIT_NUMBER_FIELD_ID)].filter(Boolean).join(" ");
  const next = mergeProperties(value(ALL_PROPERTIES_FIELD_ID), [address || complexUnit], entry);
  if (next === null) return;
  await ghl(`/contacts/${contactId}`, {
    token,
    method: "PUT",
    body: JSON.stringify({ customFields: [{ id: ALL_PROPERTIES_FIELD_ID, field_value: next }] }),
  });
}

async function recentNotes(token: string, contactId: string): Promise<GhlNote[]> {
  const data = await ghl(`/contacts/${contactId}/notes`, { token, method: "GET" });
  return Array.isArray(data?.notes) ? data.notes : [];
}

/** A task for Josh to call the owner. Made here because GHL's workflow task step failed with "Not found". */
async function createJoshTask(token: string, contactId: string, lead: LeadInput, now: Date) {
  const name = `${lead.firstName} ${lead.lastName}`.trim();
  await ghl(`/contacts/${contactId}/tasks`, {
    token,
    method: "POST",
    body: JSON.stringify({
      title: `Call new owner inquiry: ${name}`,
      body: `Website inquiry (${lead.formName}). Property or message: ${lead.message || "(none)"}. Phone: ${lead.phone}.`,
      dueDate: now.toISOString(),
      completed: false,
      assignedTo: JOSH_USER_ID,
    }),
  });
}

type Opportunity = { id: string; status?: string; pipelineId?: string; assignedTo?: string | null };

async function ownerSalesOpportunities(token: string, locationId: string, contactId: string): Promise<Opportunity[]> {
  // camelCase: GHL rejects location_id / contact_id here with a 422.
  const q = new URLSearchParams({
    locationId,
    contactId,
    pipelineId: OWNER_SALES_PIPELINE_ID,
    status: "all",
  });
  const found = await ghl(`/opportunities/search?${q}`, { token, method: "GET" });
  return (found?.opportunities || []).filter((o: Opportunity) => o.pipelineId === OWNER_SALES_PIPELINE_ID);
}

/**
 * How long after the tags the old "owner lead" workflow is done with a new contact's opportunity.
 * It creates it about a second after the tag and touches it again about a second later.
 */
export const ownerWorkflowWait = { delayMs: 6000 };

/** Runs work after the response is sent. Swapped out in tests so they can wait for it. */
export const background = { run: (p: Promise<unknown>) => waitUntil(p) };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "owner lead" was new to the contact, so the old workflow made the Owner Sales opportunity (unassigned).
 * Once it is done, upsert (matched by contact and pipeline in GHL's database, not its delayed search
 * index) assigns Josh. If the workflow made none, the upsert creates one and it is set up at New Lead.
 */
async function assignAfterWorkflow(token: string, locationId: string, contactId: string, lead: LeadInput) {
  await sleep(ownerWorkflowWait.delayMs);
  const up = await ghl("/opportunities/upsert", {
    token,
    method: "POST",
    body: JSON.stringify({ locationId, contactId, pipelineId: OWNER_SALES_PIPELINE_ID, assignedTo: JOSH_USER_ID }),
  });
  const id: string | undefined = up?.opportunity?.id;
  if (up?.new === true && id) {
    await ghl(`/opportunities/${id}`, {
      token,
      method: "PUT",
      body: JSON.stringify({
        pipelineStageId: NEW_LEAD_STAGE_ID,
        status: "open",
        name: `${lead.firstName} ${lead.lastName}`.trim(),
        monetaryValue: OPPORTUNITY_VALUE,
        source: lead.formName,
      }),
    });
  }
}

/**
 * The contact already had "owner lead" (an outreach import or a returning lead), so the old workflow
 * does not run and its opportunities are old enough to be in the search index. An open opportunity
 * stays where it is (Josh may have moved it on) and gets Josh if nobody has it; a won one is left
 * alone; a lost or abandoned one is reopened at New Lead; with none, one is created at New Lead.
 */
async function ensureOpportunity(token: string, locationId: string, contactId: string, lead: LeadInput) {
  const opps = await ownerSalesOpportunities(token, locationId, contactId);
  const open = opps.find((o) => o.status === "open");
  if (open) {
    if (!open.assignedTo) {
      await ghl(`/opportunities/${open.id}`, {
        token,
        method: "PUT",
        body: JSON.stringify({ assignedTo: JOSH_USER_ID }),
      });
    }
    return;
  }
  if (opps.some((o) => o.status === "won")) return;

  const closed = opps.find((o) => o.status === "lost" || o.status === "abandoned");
  if (closed) {
    await ghl(`/opportunities/${closed.id}`, {
      token,
      method: "PUT",
      body: JSON.stringify({ status: "open", pipelineStageId: NEW_LEAD_STAGE_ID, assignedTo: JOSH_USER_ID }),
    });
    return;
  }

  await ghl("/opportunities/", {
    token,
    method: "POST",
    body: JSON.stringify({
      locationId,
      contactId,
      pipelineId: OWNER_SALES_PIPELINE_ID,
      pipelineStageId: NEW_LEAD_STAGE_ID,
      status: "open",
      name: `${lead.firstName} ${lead.lastName}`.trim(),
      monetaryValue: OPPORTUNITY_VALUE,
      assignedTo: JOSH_USER_ID,
      source: lead.formName,
    }),
  });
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
    const saved = await saveToGhl(result.lead, quietEmail);
    quiet = saved.quiet;
    if (saved.opportunity) background.run(saved.opportunity());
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
