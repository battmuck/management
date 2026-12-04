/**
 * Lead tracking for the LeadConnector (GoHighLevel) forms embedded on this site.
 *
 * Why this exists:
 * The GTM container (GTM-WTH7C3NZ) has a custom HTML listener that pushes
 * `ghl_form_submit` to the dataLayer, and the Meta Lead, GA4 generate_lead and
 * Google Ads conversion tags all fire on that event. That listener only matches
 * a submission when the form's message contains a `full_address` field. None of
 * our forms ask for an address, so their submissions never become Leads.
 *
 * This listener catches the submissions GTM's listener skips (no
 * `full_address`) and pushes the same `ghl_form_submit` event, so the existing
 * tags fire with no GTM change. Messages that do contain `full_address` are
 * left to GTM's own listener, so nothing is counted twice.
 *
 * The agent referral form pushes `ghl_partner_form_submit` instead, so agent
 * sign-ups don't count as owner Leads in the ad accounts.
 *
 * Add `?debug_leads=1` to any page URL to log every form message to the console.
 */

type DataLayerEvent = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer?: DataLayerEvent[];
    __hvhLeadTrackingInstalled?: boolean;
  }
}

/** Forms whose submissions should not count as owner Leads. */
export const NON_OWNER_FORM_IDS: Record<string, string> = {
  OjmzRHjGXQhOs1UFlifp: "Agent Referral Form",
};

const ALLOWED_ORIGIN_SUFFIXES = ["leadconnectorhq.com", "msgsndr.com"];

/** Window (ms) during which a repeat message for the same contact is ignored. */
const DEDUPE_WINDOW_MS = 10_000;

export function isAllowedOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return ALLOWED_ORIGIN_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export type ParsedSubmission = {
  inputs: Record<string, unknown>;
  hasAddress: boolean;
};

/**
 * Finds a form submission in a LeadConnector postMessage.
 * Their messages are arrays; the submission is a JSON string holding the
 * contact's fields. Returns null for anything else (resize messages, booking
 * events and so on).
 */
export function parseSubmission(data: unknown): ParsedSubmission | null {
  if (!Array.isArray(data)) return null;
  for (const item of data) {
    if (typeof item !== "string" || !item.includes("email")) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(item);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
    const inputs = parsed as Record<string, unknown>;
    const email = inputs.email;
    if (typeof email !== "string" || !email.includes("@")) continue;
    // A contact id or a name shows this is a submitted contact, not some other message.
    if (!("customer_id" in inputs) && !("full_name" in inputs) && !("first_name" in inputs)) continue;
    return { inputs, hasAddress: item.includes("full_address") };
  }
  return null;
}

/** Finds the data-form-id of the embedded form iframe that sent a message. */
function formIdForSource(source: MessageEventSource | null): string | undefined {
  if (!source) return undefined;
  const frames = document.querySelectorAll<HTMLIFrameElement>("iframe[data-form-id]");
  for (const frame of Array.from(frames)) {
    if (frame.contentWindow === source) return frame.dataset.formId;
  }
  return undefined;
}

function makeEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const recent = new Map<string, number>();

export function handleMessage(event: MessageEvent): void {
  if (!isAllowedOrigin(event.origin)) return;

  const debug = new URLSearchParams(window.location.search).has("debug_leads");
  if (debug) console.info("[lead tracking] form message", event.origin, event.data);

  const submission = parseSubmission(event.data);
  if (!submission) return;

  // GTM's own listener handles messages that include full_address.
  if (submission.hasAddress) {
    if (debug) console.info("[lead tracking] left to GTM listener (has full_address)");
    return;
  }

  const key = String(submission.inputs.customer_id ?? submission.inputs.email);
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < DEDUPE_WINDOW_MS) return;
  recent.set(key, now);

  const formId = formIdForSource(event.source);
  const nonOwner = formId ? NON_OWNER_FORM_IDS[formId] : undefined;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: nonOwner ? "ghl_partner_form_submit" : "ghl_form_submit",
    inputs: submission.inputs,
    form_id: formId,
    event_id: makeEventId(),
    lead_source: "site_listener",
  });
  if (debug) console.info("[lead tracking] pushed", window.dataLayer[window.dataLayer.length - 1]);
}

/** Call once at startup. Safe to call more than once. */
export function installLeadTracking(): void {
  if (typeof window === "undefined" || window.__hvhLeadTrackingInstalled) return;
  window.__hvhLeadTrackingInstalled = true;
  window.addEventListener("message", handleMessage);
}

/** For tests only. */
export function _resetLeadTrackingForTests(): void {
  recent.clear();
}
