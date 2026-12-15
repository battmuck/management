import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The lookup step signs the listing it read, and the scoring step only scores
 * a listing with a valid signature. That stops anyone from sending made-up
 * listings (or other images) to the scoring step and running up the Claude bill.
 */
const secret = () => process.env.LISTING_SIGNING_SECRET || process.env.APIFY_TOKEN || "";

export function sign(payload: unknown): string {
  return createHmac("sha256", secret()).update(JSON.stringify(payload)).digest("hex");
}

export function verify(payload: unknown, signature: unknown): boolean {
  if (typeof signature !== "string" || !secret()) return false;
  const expected = Buffer.from(sign(payload), "hex");
  const given = Buffer.from(signature, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
