/**
 * Client side of the owner lead form.
 *
 * One submit produces one Lead in Meta, sent twice with the same event id:
 * from the browser pixel here, and from the server in /api/lead (Conversions
 * API). Meta merges the two. The server copy is the one that matters when the
 * visitor has an ad blocker; the browser copy adds cookies and page context.
 */
export type LeadFormValues = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  message: string;
  smsConsent: boolean;
  website: string; // honeypot
};

import { getAttribution } from "./attribution";

export const META_PIXEL_ID = "1274460218113655";

function cookie(name: string): string {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "";
}

/** _fbc is set by the pixel; if it hasn't been yet, build it from ?fbclid. */
export function getFbc(): string {
  const existing = cookie("_fbc");
  if (existing) return existing;
  const fbclid = new URLSearchParams(window.location.search).get("fbclid");
  return fbclid ? `fb.1.${Date.now()}.${fbclid}` : "";
}

export function newEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type SubmitArgs = {
  values: LeadFormValues;
  formId: string;
  formName: string;
  elapsedMs: number;
};

export async function submitLead({ values, formId, formName, elapsedMs }: SubmitArgs): Promise<void> {
  const eventId = newEventId();
  const res = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...values,
      formId,
      formName,
      eventId,
      elapsedMs,
      sourceUrl: window.location.href,
      fbp: cookie("_fbp"),
      fbc: getFbc(),
      attribution: getAttribution(),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || "Something went wrong. Please try again.");

  // Browser-side Lead with the same event id, so Meta dedupes against the server copy.
  try {
    window.fbq?.("trackSingle", META_PIXEL_ID, "Lead", { form_id: formId }, { eventID: eventId });
  } catch {
    /* the server event already covers it */
  }
  // Keeps the existing GA4 and Google Ads conversion tags firing.
  (window.dataLayer = window.dataLayer || []).push({
    event: "ghl_form_submit",
    form_id: formId,
    event_id: eventId,
    lead_source: "native_form",
  });
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}
