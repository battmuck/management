/**
 * Rules for one website inquiry: how it is written to the GHL contact as a note,
 * and when a submission only repeats a recent one (so nobody is alerted twice).
 * Pure functions, so they are easy to test.
 */

/** Every inquiry note starts with this, so earlier inquiries can be found again. */
export const NOTE_PREFIX = "Website inquiry";

/** A submission with the same message inside this window is a repeat. */
export const REPEAT_WINDOW_MS = 12 * 60 * 60 * 1000;

const MESSAGE_LABEL = "Property or message: ";
const NONE = "(none)";

/** Ignores case, punctuation and filler words, so "place 804" and "Place, unit #804" match. */
export function normalizeMessage(message: string | undefined): string {
  return (message || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["unit", "apt", "apartment", "number", "no", "num"].includes(w))
    .join(" ");
}

export function inquiryNote(opts: { formName: string; message?: string; repeat: boolean; at: Date }): string {
  const head = opts.repeat
    ? `${NOTE_PREFIX} (${opts.formName}), repeat: no new alert sent`
    : `${NOTE_PREFIX} (${opts.formName})`;
  return [head, `${MESSAGE_LABEL}${opts.message?.trim() || NONE}`, `Submitted: ${opts.at.toISOString()}`].join("\n");
}

export type GhlNote = { body?: string; dateAdded?: string };

/** The message an inquiry note recorded, or null if the note is not an inquiry note. */
export function messageFromNote(body: string | undefined): string | null {
  if (!body || !body.startsWith(NOTE_PREFIX)) return null;
  const line = body.split("\n").find((l) => l.startsWith(MESSAGE_LABEL));
  if (line === undefined) return null;
  const msg = line.slice(MESSAGE_LABEL.length);
  return msg === NONE ? "" : msg;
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
