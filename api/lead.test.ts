import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler, { background, ownerWorkflowWait } from "./lead";

const body = {
  firstName: "Ana", lastName: "Kai", phone: "8085550100", email: "ana@example.com", message: "hi",
  smsConsent: true, formId: "RhDA78jWo8HwM8qSO3kN", formName: "Property Management - General",
  eventId: "evt-1", elapsedMs: 5000, fbp: "fb.1.1.2", fbc: "",
};

/** Work the route runs after responding (the opportunity); each test waits for it. */
const pending: Promise<unknown>[] = [];
background.run = (p) => { pending.push(p); };
async function settle<T>(r: Promise<T>): Promise<T> {
  const out = await r;
  await Promise.all(pending.splice(0));
  return out;
}
function handlerFrom(ip: string, b: unknown) {
  const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
  return settle(handler({ method: "POST", body: b, headers: { "x-real-ip": ip, "user-agent": "ua" } }, res).then(() => res));
}
let n = 0;
function run(b: unknown, method = "POST") {
  const res = { code: 0, json: undefined as unknown, setHeader: vi.fn(), status(c: number) { this.code = c; return { json: (j: unknown) => { res.json = j; } }; } };
  return settle(handler({ method, body: b, headers: { "x-real-ip": `9.9.9.${++n}`, "user-agent": "ua" } }, res).then(() => res));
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
    ownerWorkflowWait.delayMs = 0;
  });
  afterEach(() => vi.unstubAllGlobals());
  const path = (c: { url: string }) => c.url.replace(/\?.*/, "").replace("https://services.leadconnectorhq.com", "");
  const tagsCall = () => calls.find((c) => path(c).endsWith("/tags"))!;

  it("upserts, notes the inquiry, tags, makes Josh's task, sends Meta, then gives the workflow's opportunity to Josh", async () => {
    const res = await run(body);
    expect(res.code).toBe(200);
    expect(calls.map(path)).toEqual([
      "/contacts/upsert",
      "/contacts/id-ana@example.com/notes",
      "/contacts/id-ana@example.com/notes",
      "/contacts/id-ana@example.com",
      "/contacts/id-ana@example.com",
      "/contacts/id-ana@example.com/tags",
      "/contacts/id-ana@example.com/tags",
      "/contacts/id-ana@example.com/tags",
      "/contacts/id-ana@example.com/tasks",
      "https://graph.facebook.com/v21.0/123/events",
      "/opportunities/upsert",
    ]);
    expect(calls.map((c) => c.init.method)).toEqual(["POST", "GET", "POST", "GET", "PUT", "POST", "DELETE", "POST", "POST", "POST", "POST"]);
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({
      locationId: "loc", email: "ana@example.com", phone: "+18085550100",
      customFields: [{ id: "BC1eEjuKOYx3Iy4dcVEc", field_value: "hi" }],
    });
    const note = JSON.parse(calls[2].init.body as string).body as string;
    expect(note).toContain("Website inquiry (Property Management - General)");
    expect(note).toContain("Form: Property Management - General");
    expect(note).toMatch(/Submitted: .+ HST/);
    expect(note).toContain("First Name: Ana\nLast Name: Kai\nEmail: ana@example.com\nPhone: 8085550100");
    expect(note).toContain("Property Address or Message: hi");
    expect(note).toContain("Agreed to text messages: Yes");
    expect(note).not.toContain("repeat");
    expect(JSON.parse(calls[4].init.body as string)).toEqual({
      customFields: [{ id: "hKySiWQvnvtwIbzcnVRP", field_value: "hi" }],
    });
    expect(JSON.parse(calls[5].init.body as string).tags).toEqual(["owner lead", "src-direct", "sms consent"]);
    expect(JSON.parse(calls[6].init.body as string).tags).toEqual(["inbound-inquiry"]);
    expect(JSON.parse(calls[7].init.body as string).tags).toEqual(["inbound-inquiry"]);
    const task = JSON.parse(calls[8].init.body as string);
    expect(task).toMatchObject({ title: "Call new owner inquiry: Ana Kai", completed: false, assignedTo: "IW3NKWYf2sNQLir9n1YH" });
    expect(task.body).toContain("Property or message: hi");
    expect(Number.isNaN(Date.parse(task.dueDate))).toBe(false);
    expect(JSON.parse(calls[10].init.body as string)).toEqual({
      locationId: "loc", contactId: "id-ana@example.com", pipelineId: "S6xaPv3uaaVYb11Er3XN", assignedTo: "IW3NKWYf2sNQLir9n1YH",
    });
    const meta = JSON.parse(calls[9].init.body as string);
    expect(meta.data[0].event_id).toBe("evt-1");
    expect(meta.test_event_code).toBeUndefined();
  });

  it("sets up the opportunity at New Lead when the workflow made none and the upsert created it", async () => {
    fake.mockImplementation(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/contacts/upsert")) return ok({ new: true, contact: { id: "fresh" } });
      if (url.endsWith("/opportunities/upsert")) return ok({ new: true, opportunity: { id: "o9" } });
      return ok({});
    });
    await run({ ...body, email: "fresh@example.com" });
    const put = calls.find((c) => c.init.method === "PUT" && path(c).startsWith("/opportunities/"))!;
    expect(path(put)).toBe("/opportunities/o9");
    expect(JSON.parse(put.init.body as string)).toEqual({
      pipelineStageId: "3a19c563-0cac-4b0f-b8c6-8b10f52179c6", status: "open", name: "Ana Kai",
      monetaryValue: 700, source: "Property Management - General",
    });
  });

  it("waits for the old workflow before assigning a new contact's opportunity", async () => {
    ownerWorkflowWait.delayMs = 30;
    const started = Date.now();
    await run({ ...body, email: "waits@example.com" });
    expect(calls.some((c) => path(c) === "/opportunities/upsert")).toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(25);
    expect(calls.some((c) => path(c) === "/opportunities/search")).toBe(false);
  });

  it("never adds the old per-form tags, so the old workflows stay quiet", async () => {
    await run({ ...body, email: "oldtags@example.com" });
    expect(calls.some((c) => String(c.init.body).includes("lead-form-"))).toBe(false);
  });

  /** Answers every GHL call like `healthy`, but with the given notes and opportunities. */
  function withRecords(
    notes: unknown[],
    opportunities: unknown[] | (() => unknown[]),
    fail: string[] = [],
    contactTags: string[] = ["owner lead"],
    contactFields: { id: string; value: unknown }[] = [],
  ) {
    fake.mockImplementation(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const p = url.replace(/\?.*/, "");
      if (fail.some((f) => p.endsWith(f) && init.method === "GET")) return new Response("no", { status: 500 });
      if (fail.some((f) => p.includes(f) && init.method !== "GET")) return new Response("no", { status: 500 });
      if (p.endsWith("/contacts/upsert")) {
        // One contact per email, so the per-contact cap never links separate tests.
        const id = `c-${JSON.parse(init.body as string).email}`;
        return ok({ new: false, contact: { id, tags: contactTags } });
      }
      if (p.endsWith("/notes") && init.method === "GET") return ok({ notes });
      if (/\/contacts\/c-[^/]+$/.test(p) && init.method === "GET") return ok({ contact: { customFields: contactFields } });
      if (p.endsWith("/opportunities/search")) {
        return ok({ opportunities: typeof opportunities === "function" ? opportunities() : opportunities });
      }
      return ok({});
    });
  }
  const recent = (msg: string, minutesAgo: number) => ({
    body: `Website inquiry (Property Management - General)\nProperty or message: ${msg}\nSubmitted: x`,
    dateAdded: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
  const tagCalls = () => calls.filter((c) => path(c).endsWith("/tags"));

  it("a repeat of the same message within 12 hours is noted but alerts nobody", async () => {
    withRecords([recent("10 Wailea Ekolu place 804", 25)], []);
    const res = await run({ ...body, email: "repeat@example.com", message: "10 Wailea Ekolu Place, unit #804" });
    expect(res.code).toBe(200);
    expect(calls.map(path)).toEqual([
      "/contacts/upsert",
      "/contacts/c-repeat@example.com/notes",
      "/contacts/c-repeat@example.com/notes",
      "/contacts/c-repeat@example.com",
      "/contacts/c-repeat@example.com",
    ]);
    expect(JSON.parse(calls[2].init.body as string).body).toContain("repeat: no new alert sent");
  });

  describe("All Properties", () => {
    const ALL = "hKySiWQvnvtwIbzcnVRP";
    const allPropertiesPut = () => calls.find((c) => c.init.method === "PUT" && /^\/contacts\/[^/]+$/.test(path(c)));

    it("adds a second property under the first instead of replacing it", async () => {
      withRecords([], [], [], ["owner lead"], [{ id: ALL, value: "Wailea Ekolu 804" }]);
      await run({ ...body, email: "second@example.com", message: "Wailea Ekolu 1608" });
      expect(JSON.parse(allPropertiesPut()!.init.body as string)).toEqual({
        customFields: [{ id: ALL, field_value: "Wailea Ekolu 804\nWailea Ekolu 1608" }],
      });
    });

    it("starts the list from the property address the contact already has", async () => {
      withRecords([], [], [], ["owner lead"], [{ id: "kojNmJCs7hjGQJ9Y80Kg", value: "10 Wailea Ekolu Place # 804" }]);
      await run({ ...body, email: "seed@example.com", message: "Wailea Alua 202" });
      expect(JSON.parse(allPropertiesPut()!.init.body as string).customFields[0].field_value)
        .toBe("10 Wailea Ekolu Place # 804\nWailea Alua 202");
    });

    it("falls back to complex and unit when there is no property address", async () => {
      withRecords([], [], [], ["owner lead"], [
        { id: "wwvvoJDxAaVhoqjbZqB6", value: "Palms at Wailea" }, { id: "UeK47LG3BD5v4wuFHF5j", value: "1706" },
      ]);
      await run({ ...body, email: "complex@example.com", message: "Kihei Kai Nani 131" });
      expect(JSON.parse(allPropertiesPut()!.init.body as string).customFields[0].field_value)
        .toBe("Palms at Wailea 1706\nKihei Kai Nani 131");
    });

    it("leaves the list alone when the property is already on it", async () => {
      withRecords([], [], [], ["owner lead"], [{ id: ALL, value: "10 Wailea Ekolu Place # 804" }]);
      await run({ ...body, email: "same@example.com", message: "10 Wailea Ekolu place unit 804" });
      expect(allPropertiesPut()).toBeUndefined();
    });

    it("does not read or change the list when the property box is empty", async () => {
      withRecords([], []);
      await run({ ...body, email: "nobox@example.com", message: "" });
      expect(calls.some((c) => path(c) === "/contacts/c-nobox@example.com")).toBe(false);
    });

    it("still alerts when the list can't be updated", async () => {
      withRecords([], []);
      const records = fake.getMockImplementation()!;
      fake.mockImplementation(async (url: string, init: RequestInit) =>
        url.replace(/\?.*/, "").endsWith("/contacts/c-listfail@example.com")
          ? (calls.push({ url, init }), new Response("no", { status: 500 }))
          : records(url, init));
      const res = await run({ ...body, email: "listfail@example.com" });
      expect(res.code).toBe(200);
      expect(tagCalls().length).toBe(3);
    });
  });

  it("a different property from the same owner is a new inquiry", async () => {
    withRecords([recent("10 Wailea Ekolu place 1608", 25)], []);
    await run({ ...body, email: "twounits@example.com", message: "10 Wailea Ekolu place 804" });
    expect(tagCalls().length).toBe(3);
    expect(calls.some((c) => c.url.includes("graph.facebook.com"))).toBe(true);
  });

  it("the same message after 12 hours is a new inquiry", async () => {
    withRecords([recent("hi", 13 * 60)], []);
    await run({ ...body, email: "later@example.com" });
    expect(tagCalls().length).toBe(3);
  });

  it("still alerts when the notes can't be read", async () => {
    withRecords([], [], ["/notes"]);
    const res = await run({ ...body, email: "notesdown@example.com" });
    expect(res.code).toBe(200);
    expect(tagCalls().length).toBe(3);
  });

  it("leaves an assigned open opportunity where it is", async () => {
    withRecords([], [{ id: "o1", status: "open", pipelineId: "S6xaPv3uaaVYb11Er3XN", assignedTo: "someone" }]);
    await run({ ...body, email: "openopp@example.com" });
    expect(calls.some((c) => path(c).startsWith("/opportunities/") && c.init.method !== "GET")).toBe(false);
    expect(tagCalls().length).toBe(3);
  });

  it("gives Josh an open opportunity nobody has, without moving it", async () => {
    withRecords([], [{ id: "o4", status: "open", pipelineId: "S6xaPv3uaaVYb11Er3XN", assignedTo: null }]);
    await run({ ...body, email: "unassigned@example.com" });
    const put = calls.find((c) => c.init.method === "PUT" && path(c).startsWith("/opportunities/"))!;
    expect(path(put)).toBe("/opportunities/o4");
    expect(JSON.parse(put.init.body as string)).toEqual({ assignedTo: "IW3NKWYf2sNQLir9n1YH" });
  });

  it("searches instead when the contact already had owner lead (the workflow will not run)", async () => {
    withRecords([], []);
    await run({ ...body, email: "imported@example.com" });
    const search = calls.filter((c) => path(c) === "/opportunities/search");
    expect(search.length).toBe(1);
    expect(search[0].url).toContain("contactId=c-imported%40example.com");
    expect(calls.some((c) => path(c) === "/opportunities/" && c.init.method === "POST")).toBe(true);
    expect(calls.some((c) => path(c) === "/opportunities/upsert")).toBe(false);
  });

  it("still alerts and makes the opportunity when the task can't be created", async () => {
    withRecords([], [], ["/tasks"]);
    const res = await run({ ...body, email: "taskdown@example.com" });
    expect(res.code).toBe(200);
    expect(tagCalls().length).toBe(3);
    expect(calls.some((c) => path(c) === "/opportunities/" && c.init.method === "POST")).toBe(true);
  });

  it("reopens a lost opportunity at New Lead for Josh", async () => {
    withRecords([], [{ id: "o2", status: "lost", pipelineId: "S6xaPv3uaaVYb11Er3XN" }]);
    await run({ ...body, email: "lostopp@example.com" });
    const put = calls.find((c) => c.init.method === "PUT" && path(c).startsWith("/opportunities/"))!;
    expect(path(put)).toBe("/opportunities/o2");
    expect(JSON.parse(put.init.body as string)).toEqual({
      status: "open", pipelineStageId: "3a19c563-0cac-4b0f-b8c6-8b10f52179c6", assignedTo: "IW3NKWYf2sNQLir9n1YH",
    });
    expect(calls.some((c) => path(c) === "/opportunities/" && c.init.method === "POST")).toBe(false);
  });

  it("ignores opportunities in other pipelines and creates one in Owner Sales", async () => {
    withRecords([], [{ id: "o3", status: "open", pipelineId: "Lu2B7vf2zv7Ua3yAVegm" }]);
    await run({ ...body, email: "otherpipe@example.com" });
    expect(calls.some((c) => path(c) === "/opportunities/" && c.init.method === "POST")).toBe(true);
  });

  it("still alerts when the opportunity can't be created", async () => {
    withRecords([], [], ["/opportunities"]);
    const res = await run({ ...body, email: "oppdown@example.com" });
    expect(res.code).toBe(200);
    expect(tagCalls().length).toBe(3);
    expect(calls.some((c) => c.url === SLACK)).toBe(false);
  });

  it("does not clear an earlier message when the box is left empty", async () => {
    await run({ ...body, email: "nomsg@example.com", message: "" });
    expect(JSON.parse(calls[0].init.body as string).customFields).toBeUndefined();
  });

  it("does not add the sms consent tag when the box is unchecked", async () => {
    await run({ ...body, email: "noconsent@example.com", smsConsent: false });
    expect(JSON.parse(tagsCall().init.body as string).tags).toEqual(["owner lead", "src-direct"]);
  });

  it("never adds the sms consent tag to a contact that already existed", async () => {
    await run({ ...body, email: "old-owner@example.com", smsConsent: true });
    expect(JSON.parse(tagsCall().init.body as string).tags).toEqual(["owner lead", "src-direct"]);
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
