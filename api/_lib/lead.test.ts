import { describe, expect, it } from "vitest";
import { buildMetaEvent, normalizePhone, sha256, validateLead } from "./lead";

const good = {
  firstName: "Ana", lastName: "Kai", phone: "(808) 555-0100", email: " Ana@Example.com ",
  formId: "RhDA78jWo8HwM8qSO3kN", formName: "Property Management - General", eventId: "e1", elapsedMs: 5000,
};

describe("validateLead", () => {
  it("accepts a good lead and normalizes email", () => {
    const r = validateLead(good);
    expect(r.ok && r.lead.email).toBe("ana@example.com");
  });
  it("silently drops honeypot and instant submits", () => {
    expect(validateLead({ ...good, website: "x" })).toMatchObject({ ok: false, silent: true });
    expect(validateLead({ ...good, elapsedMs: 200 })).toMatchObject({ ok: false, silent: true });
  });
  it("rejects bad email, phone, unknown form", () => {
    expect(validateLead({ ...good, email: "nope" }).ok).toBe(false);
    expect(validateLead({ ...good, phone: "123" }).ok).toBe(false);
    expect(validateLead({ ...good, formId: "other" }).ok).toBe(false);
  });
});

describe("meta event", () => {
  it("hashes identifiers and keeps the event id", () => {
    const r = validateLead(good);
    if (!r.ok) throw new Error("invalid");
    const e = buildMetaEvent(r.lead, { nowSec: 1, ip: "1.2.3.4", userAgent: "ua" });
    expect(e.event_name).toBe("Lead");
    expect(e.event_id).toBe("e1");
    expect((e.user_data as { em: string[]; ph: string[] }).em[0]).toBe(sha256("ana@example.com"));
    expect((e.user_data as { em: string[]; ph: string[] }).ph[0]).toBe(sha256("18085550100"));
  });
  it("normalizes phones", () => {
    expect(normalizePhone("808-555-0100")).toBe("+18085550100");
    expect(normalizePhone("1 808 555 0100")).toBe("+18085550100");
  });
});
