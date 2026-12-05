import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "./lead";

const body = {
  firstName: "Ana", lastName: "Kai", phone: "8085550100", email: "ana@example.com", message: "hi",
  smsConsent: true, formId: "RhDA78jWo8HwM8qSO3kN", formName: "Property Management - General",
  eventId: "evt-1", elapsedMs: 5000, fbp: "fb.1.1.2", fbc: "",
};

function run(b: unknown, method = "POST") {
  const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
  return handler({ method, body: b, headers: { "x-forwarded-for": "9.9.9.9", "user-agent": "ua" } }, res).then(() => res);
}

describe("POST /api/lead", () => {
  const calls: { url: string; init: RequestInit }[] = [];
  beforeEach(() => {
    calls.length = 0;
    process.env.GHL_API_TOKEN = "t"; process.env.GHL_LOCATION_ID = "loc";
    process.env.META_PIXEL_ID = "123"; process.env.META_CAPI_ACCESS_TOKEN = "m";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const json = url.includes("/contacts/upsert") ? { contact: { id: "c1" } } : {};
      return new Response(JSON.stringify(json), { status: 200 });
    }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("saves to GHL, re-adds the trigger tag, and sends Meta with the same event id", async () => {
    const res = await run(body);
    expect(res.code).toBe(200);
    expect(calls.map((c) => c.url.replace(/\?.*/, ""))).toEqual([
      "https://services.leadconnectorhq.com/contacts/upsert",
      "https://services.leadconnectorhq.com/contacts/c1/tags",
      "https://services.leadconnectorhq.com/contacts/c1/tags",
      "https://graph.facebook.com/v21.0/123/events",
    ]);
    expect(calls.map((c) => c.init.method)).toEqual(["POST", "DELETE", "POST", "POST"]);
    const meta = JSON.parse(calls[3].init.body as string);
    expect(meta.data[0].event_id).toBe("evt-1");
    expect(meta.data[0].event_name).toBe("Lead");
    expect(meta.test_event_code).toBeUndefined();
  });

  it("still succeeds when Meta fails, and fails clearly when GHL fails", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) =>
      url.includes("graph.facebook.com") ? new Response("no", { status: 500 }) : new Response(JSON.stringify({ contact: { id: "c1" } }), { status: 200 }));
    expect((await run(body)).code).toBe(200);
    (fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => new Response("no", { status: 500 }));
    expect((await run(body)).code).toBe(502);
  });

  it("drops bots without touching GHL or Meta", async () => {
    expect((await run({ ...body, website: "spam" })).code).toBe(200);
    expect(calls.length).toBe(0);
    expect((await run(body, "GET")).code).toBe(405);
  });
});
