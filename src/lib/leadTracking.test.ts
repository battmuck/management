import { beforeEach, describe, expect, it } from "vitest";
import { handleMessage, isAllowedOrigin, parseSubmission, _resetLeadTrackingForTests } from "./leadTracking";

const contact = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ customer_id: "abc123", full_name: "Pat Owner", email: "pat@example.com", phone: "+18085550100", ...extra });

const msg = (data: unknown, origin = "https://api.leadconnectorhq.com", source: MessageEventSource | null = null) =>
  ({ data, origin, source }) as MessageEvent;

describe("isAllowedOrigin", () => {
  it("accepts LeadConnector origins only", () => {
    expect(isAllowedOrigin("https://api.leadconnectorhq.com")).toBe(true);
    expect(isAllowedOrigin("https://link.msgsndr.com")).toBe(true);
    expect(isAllowedOrigin("https://evil-leadconnectorhq.com")).toBe(false);
    expect(isAllowedOrigin("https://example.com")).toBe(false);
  });
});

describe("parseSubmission", () => {
  it("finds a submission without an address", () => {
    const r = parseSubmission(["set-sticky-contacts", "", contact()]);
    expect(r?.inputs.email).toBe("pat@example.com");
    expect(r?.hasAddress).toBe(false);
  });
  it("flags submissions that include full_address", () => {
    expect(parseSubmission(["x", "", contact({ full_address: "" })])?.hasAddress).toBe(true);
  });
  it("ignores other messages", () => {
    expect(parseSubmission("[iFrameSizer]123:456")).toBeNull();
    expect(parseSubmission(["msgsndr-booking-complete", { calendarId: "x" }])).toBeNull();
    expect(parseSubmission(["x", "", JSON.stringify({ email: "not-an-email" })])).toBeNull();
  });
});

describe("handleMessage", () => {
  beforeEach(() => {
    window.dataLayer = [];
    _resetLeadTrackingForTests();
    document.body.innerHTML = "";
  });

  it("pushes ghl_form_submit once for a submission without an address", () => {
    handleMessage(msg(["x", "", contact()]));
    handleMessage(msg(["x", "", contact()]));
    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer![0].event).toBe("ghl_form_submit");
    expect(window.dataLayer![0].event_id).toBeTruthy();
  });

  it("leaves submissions with full_address to the GTM listener", () => {
    handleMessage(msg(["x", "", contact({ full_address: "1 Main St" })]));
    expect(window.dataLayer).toHaveLength(0);
  });

  it("ignores messages from other origins", () => {
    handleMessage(msg(["x", "", contact()], "https://example.com"));
    expect(window.dataLayer).toHaveLength(0);
  });

  it("tags the agent referral form as a partner submission", () => {
    const frame = document.createElement("iframe");
    frame.dataset.formId = "OjmzRHjGXQhOs1UFlifp";
    document.body.appendChild(frame);
    handleMessage(msg(["x", "", contact()], undefined, frame.contentWindow));
    expect(window.dataLayer![0].event).toBe("ghl_partner_form_submit");
    expect(window.dataLayer![0].form_id).toBe("OjmzRHjGXQhOs1UFlifp");
  });
});
