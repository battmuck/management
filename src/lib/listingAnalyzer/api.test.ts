import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Exercises the two Vercel functions end to end with Apify and Claude mocked,
 * so no real lookups or API calls happen.
 */
vi.mock("../../../api/_lib/assess", () => ({
  assessListing: vi.fn(async () => ({
    photos: { score: 72, verdict: "Bright photos.", strengths: ["Good light"], fixes: ["Lead with the ocean view"] },
    titleDescription: { score: 58, verdict: "Generic title.", strengths: [], fixes: ["Name the view in the title"] },
    bestFeatures: ["Ocean view", "Walk to the beach"],
    summary: "Great reviews. The title undersells the view.",
  })),
}));

const apifyItem = {
  id: "53997462",
  title: "Kihei condo",
  description: "Nice place. ".repeat(60),
  rating: { guestSatisfaction: 4.9, reviewsCount: 88 },
  images: Array.from({ length: 24 }, (_, i) => ({ imageUrl: `https://a0.muscache.com/im/pictures/${i}.jpg`, caption: "" })),
  host: { name: "Pat", isSuperHost: true, about: "Local host who loves Maui and answers fast." },
  highlights: [{ title: "Pat is a Superhost", type: "LISTING_SUPER_HOST" }],
  amenities: [{ title: "Kitchen", values: Array.from({ length: 30 }, (_, i) => ({ title: `A${i}`, available: true })) }],
};

const post = (path: string, body: unknown) =>
  new Request(`https://example.com${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", host: "example.com", origin: "https://example.com", "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}` },
    body: JSON.stringify(body),
  });

describe("listing analyzer API", () => {
  beforeEach(() => {
    vi.stubEnv("APIFY_TOKEN", "test-token");
    vi.stubEnv("LISTING_SIGNING_SECRET", "test-secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("looks up a listing, then scores it with a valid signature", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([apifyItem]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { POST: lookup } = await import("../../../api/listing-lookup");
    const { POST: score } = await import("../../../api/listing-score");

    const res = await lookup(post("/api/listing-lookup", { url: "https://www.airbnb.com/rooms/53997462?adults=2" }));
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.listing.photos).toHaveLength(24);
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toContain("tri_angle~airbnb-rooms-urls-scraper/run-sync-get-dataset-items");
    expect(JSON.parse(String(init.body)).startUrls[0].url).toBe("https://www.airbnb.com/rooms/53997462");

    const scored = await (await score(post("/api/listing-score", { listing: data.listing, signature: data.signature }))).json();
    expect(scored.ok).toBe(true);
    expect(scored.result.categories.map((c: { key: string }) => c.key)).toEqual([
      "photos", "titleDescription", "reviews", "completeness", "host",
    ]);
    expect(scored.result.overall).toBeGreaterThan(0);
  });

  it("refuses to score a listing whose signature doesn't match", async () => {
    const { POST: score } = await import("../../../api/listing-score");
    const res = await score(post("/api/listing-score", { listing: { id: "1", title: "Fake", photos: [] }, signature: "00" }));
    expect(res.status).toBe(400);
  });

  it("tells the page to ask the owner when the lookup fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("busy", { status: 502 })));
    const { POST: lookup } = await import("../../../api/listing-lookup");
    const data = await (await lookup(post("/api/listing-lookup", { url: "airbnb.com/rooms/777777" }))).json();
    expect(data).toMatchObject({ ok: false, reason: "lookup_failed", listingUrl: "https://www.airbnb.com/rooms/777777" });
  });

  it("scores the owner's answers when there was no lookup", async () => {
    const { POST: score } = await import("../../../api/listing-score");
    const scored = await (
      await score(post("/api/listing-score", { owner: { url: "airbnb.com/rooms/777777", title: "Kihei condo", rating: "4.7", reviewsCount: "12" } }))
    ).json();
    expect(scored.ok).toBe(true);
    const completeness = scored.result.categories.find((c: { key: string }) => c.key === "completeness");
    expect(completeness.score).toBeNull();
  });

  it("rejects posts from other sites", async () => {
    const { POST: lookup } = await import("../../../api/listing-lookup");
    const req = new Request("https://example.com/api/listing-lookup", {
      method: "POST",
      headers: { host: "example.com", origin: "https://evil.example" },
      body: "{}",
    });
    expect((await lookup(req)).status).toBe(403);
  });
});
