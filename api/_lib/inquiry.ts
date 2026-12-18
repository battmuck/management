/**
 * Rules for one website inquiry: how it is written to the GHL contact as a note,
 * and when a submission only repeats a recent one (so nobody is alerted twice).
 * Pure functions, so they are easy to test.
 */

/** Notes written before Dec 18, 2026 start with this. */
export const NOTE_PREFIX = "Website inquiry";
const SUBMITTED_LABEL = "Submitted: ";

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
};

/** "Dec 17, 2026, 2:47 pm", in Hawaii time (HVH works in Hawaii time). */
export function hawaiiTime(at: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Pacific/Honolulu",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(at)
    .replace(/\s?(AM|PM)$/, (m) => ` ${m.trim().toLowerCase()}`);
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
 * The note added to the contact for every submission: the form, when it was sent
 * (Hawaii time), then every field in the order the form shows it, with the answer given.
 * It keeps what the owner first wrote even after someone edits the contact's fields.
 */
export function inquiryNote(sub: Submission, opts: { repeat: boolean; at: Date }): string {
  const answer = (v: string | undefined) => v?.trim() || NONE;
  return [
    `${sub.formName} form${opts.repeat ? " (repeat, no new alert sent)" : ""}`,
    `${SUBMITTED_LABEL}${hawaiiTime(opts.at)}`,
    `First Name: ${answer(sub.firstName)}`,
    `Last Name: ${answer(sub.lastName)}`,
    `Email: ${answer(sub.email)}`,
    `Phone: ${answer(sub.phone)}`,
    `${MESSAGE_LABEL}${answer(sub.message)}`,
    `Text message consent: ${sub.smsConsent ? "Yes" : "No"}`,
  ].join("\n");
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
  if (!body) return null;
  const lines = body.split("\n");
  // Current notes have a "Submitted:" line; older ones start with "Website inquiry".
  if (!body.startsWith(NOTE_PREFIX) && !lines.some((l) => l.startsWith(SUBMITTED_LABEL))) return null;
  const labels = [MESSAGE_LABEL, ...LEGACY_MESSAGE_LABELS];
  for (const l of lines) {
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
