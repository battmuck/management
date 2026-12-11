import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "./lead";

const body = {
  firstName: "Ana", lastName: "Kai", phone: "8085550100", email: "ana@example.com", message: "hi",
  smsConsent: true, formId: "RhDA78jWo8HwM8qSO3kN", formName: "Property Management - General",
  eventId: "evt-1", elapsedMs: 5000, fbp: "fb.1.1.2", fbc: "",
};

function handlerFrom(ip: string, b: unknown) {
  const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
  return handler({ method: "POST", body: b, headers: { "x-real-ip": ip, "user-agent": "ua" } }, res).then(() => res);
}
let n = 0;
function run(b: unknown, method = "POST") {
  const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
  return handler({ method, body: b, headers: { "x-real-ip": `9.9.9.${++n}`, "user-agent": "ua" } }, res).then(() => res);
}

describe("POST /api/lead", () => {
  const calls: { url: string; init: RequestInit }[] = [];
  let upsertId: string | null = null; // null = one contact id per email
  const SLACK = "https://hooks.slack.test/fallback";
  const ok = (json: unknown) => new Response(JSON.stringify(json), { status: 200 });
  const healthy = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/contacts/upsert")) {
      const email = JSON.parse(init.body as string).email;
      return ok({ new: !email.startsWith("old"), contact: { id: upsertId ?? `id-${email}` } });
    }
    return ok({});
  };
  const fake = vi.fn(healthy);
  beforeEach(() => {
    calls.length = 0;
    upsertId = null;
    process.env.GHL_API_TOKEN = "t"; process.env.GHL_LOCATION_ID = "loc";
    process.env.META_PIXEL_ID = "123"; process.env.META_CAPI_ACCESS_TOKEN = "m";
    process.env.SLACK_LEAD_FALLBACK_URL = SLACK;
    fake.mockReset();
    fake.mockImplementation(healthy);
    vi.stubGlobal("fetch", fake);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());
  const path = (c: { url: string }) => c.url.replace(/\?.*/, "").replace("https://services.leadconnectorhq.com", "");

  it("upserts once, adds tags, re-adds the trigger tag, and sends Meta with the same event id", async () => {
    const res = await run(body);
    expect(res.code).toBe(200);
    expect(calls.map(path)).toEqual([
      "/contacts/upsert",
      "/contacts/id-ana@example.com/tags",
      "/contacts/id-ana@example.com/tags",
      "/contacts/id-ana@example.com/tags",
      "https://graph.facebook.com/v21.0/123/events",
    ]);
    expect(calls.map((c) => c.init.method)).toEqual(["POST", "POST", "DELETE", "POST", "POST"]);
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({
      locationId: "loc", email: "ana@example.com", phone: "+18085550100",
      customFields: [{ id: "BC1eEjuKOYx3Iy4dcVEc", field_value: "hi" }],
    });
    expect(JSON.parse(calls[1].init.body as string).tags).toEqual(["owner lead", "sms consent"]);
    expect(calls[2].init.body).toContain("lead-form-general");
    expect(calls[3].init.body).toContain("lead-form-general");
    const meta = JSON.parse(calls[4].init.body as string);
    expect(meta.data[0].event_id).toBe("evt-1");
    expect(meta.test_event_code).toBeUndefined();
  });

  it("does not clear an earlier message when the box is left empty", async () => {
    await run({ ...body, email: "nomsg@example.com", message: "" });
    expect(JSON.parse(calls[0].init.body as string).customFields).toBeUndefined();
  });

  it("does not add the sms consent tag when the box is unchecked", async () => {
    await run({ ...body, email: "noconsent@example.com", smsConsent: false });
    expect(JSON.parse(calls[1].init.body as string).tags).toEqual(["owner lead"]);
  });

  it("never adds the sms consent tag to a contact that already existed", async () => {
    await run({ ...body, email: "old-owner@example.com", smsConsent: true });
    expect(JSON.parse(calls[1].init.body as string).tags).toEqual(["owner lead"]);
  });

  it("still succeeds when Meta fails", async () => {
    fake.mockImplementationOnce(async (url: string, init: RequestInit) => { calls.push({ url, init }); return ok({ contact: { id: "m1" } }); });
    fake.mockImplementation(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return url.includes("graph.facebook.com") ? new Response("no", { status: 500 }) : ok({});
    });
    expect((await run({ ...body, email: "metafail@example.com" })).code).toBe(200);
  });

  it("posts the lead to Slack and still shows success when GHL fails", async () => {
    fake.mockImplementation(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return url.includes("leadconnectorhq") ? new Response("down", { status: 500 }) : ok({});
    });
    const res = await run({ ...body, email: "ghldown@example.com", message: "<!channel> hi" });
    expect(res.code).toBe(200);
    const slack = calls.find((c) => c.url === SLACK)!;
    const text = JSON.parse(slack.init.body as string).text as string;
    expect(text).toContain("ghldown@example.com");
    expect(text).toContain("8085550100");
    expect(text).toContain("&lt;!channel&gt; hi");
    expect(text).not.toContain("<!channel>");
    expect(calls.some((c) => c.url.includes("graph.facebook.com"))).toBe(true);
  });

  it("shows the error only when GHL and Slack both fail", async () => {
    fake.mockImplementation(async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response("no", { status: 500 }); });
    expect((await run({ ...body, email: "bothdown@example.com" })).code).toBe(502);
  });

  it("rate limits repeat submits for one email from one IP, not from other IPs", async () => {
    const same = (b: unknown) => handlerFrom("5.5.5.5", b);
    for (let i = 0; i < 3; i++) expect((await same({ ...body, email: "spam@example.com" })).code).toBe(200);
    expect((await same({ ...body, email: "spam@example.com" })).code).toBe(429);
    expect((await run({ ...body, email: "spam@example.com" })).code).toBe(200);
  });

  it("never returns the GHL contact id to the browser", async () => {
    const res = await run({ ...body, email: "idcheck@example.com" });
    expect(JSON.stringify(res.json)).not.toContain("id-");
  });

  it("quietly caps workflows and Meta for one email across many IPs and ignores a forged x-forwarded-for", async () => {
    for (let i = 0; i < 10; i++) await run({ ...body, email: "many@example.com" });
    calls.length = 0;
    expect((await run({ ...body, email: "many@example.com" })).code).toBe(200);
    expect(calls.map((c) => c.url)).toEqual(["https://services.leadconnectorhq.com/contacts/upsert"]); // lead saved, no tags, no Meta
    const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
    for (let i = 0; i < 7; i++) await handler({ method: "POST", body: { ...body, email: `f${i}@example.com` }, headers: { "x-real-ip": "7.7.7.7", "x-forwarded-for": `1.1.1.${i}` } }, res);
    expect(res.code).toBe(429);
  });

  it("caps workflows per contact even when the emails differ", async () => {
    upsertId = "same-person";
    for (let i = 0; i < 10; i++) await run({ ...body, email: `alias${i}@example.com` });
    calls.length = 0;
    expect((await run({ ...body, email: "alias-new@example.com" })).code).toBe(200);
    expect(calls.map(path)).toEqual(["/contacts/upsert"]);
  });

  it("drops bots without touching GHL or Meta", async () => {
    expect((await run({ ...body, website: "spam" })).code).toBe(200);
    expect(calls.length).toBe(0);
    expect((await run({ ...body, elapsedMs: undefined })).code).toBe(200);
    expect(calls.length).toBe(0);
    expect((await run(body, "GET")).code).toBe(405);
  });
});
