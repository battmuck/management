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
  let existing = false;
  let existingPhone = "";
  let phoneMatch = false;
  let existingFields: unknown[] = [];
  beforeEach(() => {
    calls.length = 0;
    existing = false;
    existingPhone = "";
    existingFields = [];
    phoneMatch = false;
    process.env.GHL_API_TOKEN = "t"; process.env.GHL_LOCATION_ID = "loc";
    process.env.META_PIXEL_ID = "123"; process.env.META_CAPI_ACCESS_TOKEN = "m";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const json = url.includes("/duplicate") ? ((existing && url.includes("email=")) || (phoneMatch && url.includes("number=")) ? { contact: { id: "old1" } } : {}) : url.endsWith("/contacts/old1") && init.method === "GET" ? { contact: { id: "old1", phone: existingPhone, customFields: existingFields } } : url.includes("/contacts/") && init.method === "POST" && !url.includes("/tags") && !url.includes("/notes") ? { contact: { id: "c1" } } : {};
      return new Response(JSON.stringify(json), { status: 200 });
    }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("saves to GHL, re-adds the trigger tag, and sends Meta with the same event id", async () => {
    const res = await run(body);
    expect(res.code).toBe(200);
    expect(calls.map((c) => c.url.replace(/\?.*/, ""))).toEqual([
      "https://services.leadconnectorhq.com/contacts/search/duplicate",
      "https://services.leadconnectorhq.com/contacts/search/duplicate",
      "https://services.leadconnectorhq.com/contacts/",
      "https://services.leadconnectorhq.com/contacts/c1/tags",
      "https://services.leadconnectorhq.com/contacts/c1/tags",
      "https://graph.facebook.com/v21.0/123/events",
    ]);
    expect(calls.map((c) => c.init.method)).toEqual(["GET", "GET", "POST", "DELETE", "POST", "POST"]);
    expect(calls[0].url).toContain("email=");
    expect(calls[1].url).toContain("number=%2B18085550100");
    const meta = JSON.parse(calls[5].init.body as string);
    expect(meta.data[0].event_id).toBe("evt-1");
    expect(meta.data[0].event_name).toBe("Lead");
    expect(meta.test_event_code).toBeUndefined();
    expect(calls[3].init.body).toContain("lead-form-general");
    expect(calls[4].init.body).toContain("lead-form-general");
  });

  it("still succeeds when Meta fails, and fails clearly when GHL fails", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) =>
      url.includes("graph.facebook.com") ? new Response("no", { status: 500 }) : new Response(JSON.stringify({ contact: { id: "c1" } }), { status: 200 }));
    expect((await run(body)).code).toBe(200);
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => new Response("no", { status: 500 }));
    expect((await run(body)).code).toBe(502);
  });

  it("does not overwrite an existing contact, only adds a note and tags", async () => {
    existing = true;
    expect((await run({ ...body, email: "old@example.com" })).code).toBe(200);
    const urls = calls.map((c) => c.url.replace(/\?.*/, "").replace("https://services.leadconnectorhq.com", ""));
    expect(urls).toContain("/contacts/old1/notes");
    expect(urls).not.toContain("/contacts/");
    expect(urls).not.toContain("/contacts/upsert");
  });

  it("fills a blank phone and message on an existing contact before re-adding the alert tag", async () => {
    existing = true;
    expect((await run({ ...body, email: "nophone@example.com" })).code).toBe(200);
    const put = calls.find((c) => c.init.method === "PUT");
    expect(put?.url).toBe("https://services.leadconnectorhq.com/contacts/old1");
    expect(JSON.parse(put!.init.body as string)).toEqual({
      phone: "+18085550100",
      customFields: [{ id: "BC1eEjuKOYx3Iy4dcVEc", field_value: "hi" }],
    });
    const lastTag = Math.max(...calls.map((c, i) => (c.url.endsWith("/tags") && c.init.method === "POST" ? i : -1)));
    expect(calls.indexOf(put!)).toBeLessThan(lastTag);
  });

  it("never overwrites an existing contact's phone or message", async () => {
    existing = true;
    existingPhone = "+18085559999";
    existingFields = [{ id: "BC1eEjuKOYx3Iy4dcVEc", value: "earlier note" }];
    expect((await run({ ...body, email: "hasphone@example.com" })).code).toBe(200);
    expect(calls.some((c) => c.init.method === "PUT")).toBe(false);
  });

  it("treats a phone match as an existing contact instead of failing on a duplicate phone", async () => {
    phoneMatch = true;
    existingPhone = "+18085550100";
    expect((await run({ ...body, email: "new-address@example.com" })).code).toBe(200);
    const urls = calls.map((c) => c.url.replace(/\?.*/, "").replace("https://services.leadconnectorhq.com", ""));
    expect(urls).toContain("/contacts/old1/notes");
    expect(urls).not.toContain("/contacts/");
    expect(calls.find((c) => c.url.includes("/notes"))!.init.body).toContain("new-address@example.com");
  });

  it("still saves the lead when filling blank fields fails", async () => {
    existing = true;
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (init.method === "PUT") return new Response("dup phone", { status: 400 });
      const json = url.includes("/duplicate") ? { contact: { id: "old1" } } : url.endsWith("/contacts/old1") ? { contact: { id: "old1" } } : {};
      return new Response(JSON.stringify(json), { status: 200 });
    });
    expect((await run({ ...body, email: "putfails@example.com" })).code).toBe(200);
    expect(calls.some((c) => c.url.endsWith("/tags") && c.init.method === "POST" && String(c.init.body).includes("lead-form-general"))).toBe(true);
  });

  it("rate limits repeat submits for one email from one IP, not from other IPs", async () => {
    const same = (b: unknown) => handlerFrom("5.5.5.5", b);
    for (let i = 0; i < 3; i++) expect((await same({ ...body, email: "spam@example.com" })).code).toBe(200);
    expect((await same({ ...body, email: "spam@example.com" })).code).toBe(429);
    expect((await run({ ...body, email: "spam@example.com" })).code).toBe(200);
  });

  it("never returns the GHL contact id to the browser", async () => {
    const res = await run({ ...body, email: "idcheck@example.com" });
    expect(JSON.stringify(res.json)).not.toContain("c1");
  });

  it("writes nothing for an existing contact once over the cap", async () => {
    existing = true;
    for (let i = 0; i < 10; i++) await run({ ...body, email: "capped@example.com" });
    calls.length = 0;
    expect((await run({ ...body, email: "capped@example.com" })).code).toBe(200);
    expect(calls.every((c) => c.init.method === "GET")).toBe(true);
  });

  it("quietly caps side effects for one email across many IPs and ignores a forged x-forwarded-for", async () => {
    let code = 0;
    for (let i = 0; i < 10; i++) await run({ ...body, email: "many@example.com" });
    calls.length = 0;
    code = (await run({ ...body, email: "many@example.com" })).code;
    expect(code).toBe(200);
    const urls = calls.map((c) => c.url);
    expect(urls.some((u) => u.includes("graph.facebook.com"))).toBe(false);
    expect(urls.some((u) => u.endsWith("/tags"))).toBe(false);
    const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
    for (let i = 0; i < 7; i++) await handler({ method: "POST", body: { ...body, email: `f${i}@example.com` }, headers: { "x-real-ip": "7.7.7.7", "x-forwarded-for": `1.1.1.${i}` } }, res);
    expect(res.code).toBe(429);
  });

  it("fails closed when the duplicate lookup errors", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => new Response("no", { status: 500 }));
    expect((await run({ ...body, email: "lookup@example.com" })).code).toBe(502);
    expect(calls.some((c) => c.init.method === "POST" && c.url.endsWith("/contacts/"))).toBe(false);
  });

  it("drops bots without touching GHL or Meta", async () => {
    expect((await run({ ...body, website: "spam" })).code).toBe(200);
    expect(calls.length).toBe(0);
    expect((await run({ ...body, elapsedMs: undefined })).code).toBe(200);
    expect(calls.length).toBe(0);
    expect((await run(body, "GET")).code).toBe(405);
  });
});
