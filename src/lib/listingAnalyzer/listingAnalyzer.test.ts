import { parseListingUrl } from "./airbnbUrl";
import { normalizeApifyItem } from "./normalize";
import { buildResult, gradeFor, scoreCompleteness, scoreHost, scoreReviews } from "./score";
import type { AiAssessment, ListingData } from "./types";

describe("parseListingUrl", () => {
  it("normalizes full listing links", () => {
    expect(parseListingUrl("https://www.airbnb.com/rooms/53997462?check_in=2026-01-01&adults=2")).toEqual({
      ok: true,
      id: "53997462",
      url: "https://www.airbnb.com/rooms/53997462",
    });
    expect(parseListingUrl("airbnb.ca/rooms/plus/12345").ok).toBe(true);
    expect(parseListingUrl("https://m.airbnb.co.uk/rooms/668146487515150072/").ok).toBe(true);
  });

  it("rejects short links and other sites with a helpful message", () => {
    const short = parseListingUrl("https://abnb.me/abc123");
    expect(short.ok).toBe(false);
    if (short.ok === false) expect(short.message).toMatch(/full link/);
    expect(parseListingUrl("https://www.airbnb.com/slink/abc").ok).toBe(false);
    expect(parseListingUrl("https://www.vrbo.com/12345").ok).toBe(false);
    expect(parseListingUrl("https://airbnb.com.evil.example/rooms/123").ok).toBe(false);
    expect(parseListingUrl("").ok).toBe(false);
  });
});

describe("normalizeApifyItem", () => {
  it("reads the fields Apify documents", () => {
    const l = normalizeApifyItem(
      {
        id: "53997462",
        title: "Oceanfront Kihei Condo with Lanai",
        description: "Wake up to whales.",
        rating: { guestSatisfaction: 4.97, reviewsCount: 36 },
        images: [
          { imageUrl: "https://a0.muscache.com/im/pictures/1.jpg", caption: "Ocean view" },
          { imageUrl: "https://a0.muscache.com/im/pictures/2.jpg" },
          { imageUrl: "https://a0.muscache.com/im/pictures/1.jpg" },
        ],
        host: { name: "Alexia", isSuperHost: true, about: "Local host.", highlights: ["8 years hosting", "312 Reviews"] },
        highlights: [{ title: "Top 10% of homes", type: "LISTING_GUEST_FAVORITE" }],
        amenities: [
          { title: "Bathroom", values: [{ title: "Hair dryer", available: true }, { title: "Bathtub", available: false }] },
          { title: "Kitchen", values: [{ title: "Stove", available: true }] },
        ],
      },
      "x",
      "https://www.airbnb.com/rooms/53997462",
    );
    expect(l.title).toBe("Oceanfront Kihei Condo with Lanai");
    expect(l.rating).toBe(4.97);
    expect(l.reviewsCount).toBe(36);
    expect(l.photos).toHaveLength(2);
    expect(l.photos[0].caption).toBe("Ocean view");
    expect(l.guestFavorite).toBe(true);
    expect(l.superhost).toBe(true);
    expect(l.hostYears).toBe(8);
    expect(l.hostReviewCount).toBe(312);
    expect(l.amenitiesCount).toBe(2);
  });

  it("returns unknowns as null instead of guessing", () => {
    const l = normalizeApifyItem({ name: "Studio" }, "9", "https://www.airbnb.com/rooms/9");
    expect(l.id).toBe("9");
    expect(l.title).toBe("Studio");
    expect(l.rating).toBeNull();
    expect(l.guestFavorite).toBeNull();
    expect(l.superhost).toBeNull();
    expect(l.amenitiesCount).toBeNull();
  });
});

const base: ListingData = {
  id: "1",
  url: "https://www.airbnb.com/rooms/1",
  title: "Oceanfront Kihei Condo with Lanai",
  description: "x".repeat(900),
  photos: Array.from({ length: 32 }, (_, i) => ({ url: `https://a0.muscache.com/${i}.jpg`, caption: "Room" })),
  rating: 4.95,
  reviewsCount: 140,
  guestFavorite: true,
  superhost: true,
  hostName: "A",
  hostReviewCount: 400,
  hostYears: 6,
  hostAbout: "y".repeat(120),
  amenitiesCount: 45,
  propertyType: "Entire condo",
  personCapacity: 4,
  location: "Kihei",
  source: "lookup",
};

const ai: AiAssessment = {
  photos: { score: 60, verdict: "Good shots — wrong order.", strengths: ["Bright"], fixes: ["Lead with the view"] },
  titleDescription: { score: 80, verdict: "Clear.", strengths: [], fixes: [] },
  bestFeatures: ["Ocean view"],
  summary: "Strong reviews.",
};

describe("scoring", () => {
  it("gives a strong listing full marks on the rule-based categories", () => {
    expect(scoreReviews(base).score).toBe(100);
    expect(scoreCompleteness(base).score).toBe(100);
    expect(scoreHost(base).score).toBe(100);
  });

  it("flags a weak listing with fixes", () => {
    const weak = { ...base, rating: 4.6, reviewsCount: 4, guestFavorite: false, photos: base.photos.slice(0, 8), amenitiesCount: 12 };
    const r = scoreReviews(weak);
    expect(r.score).toBeLessThan(50);
    expect(r.fixes.length).toBeGreaterThan(1);
    expect(scoreCompleteness(weak).score).toBeLessThan(85);
  });

  it("leaves the host profile unscored when nothing about the host is known", () => {
    const h = scoreHost({ ...base, superhost: null, hostReviewCount: null, hostYears: null, hostAbout: null });
    expect(h.score).toBeNull();
  });

  it("weights the overall score, skips unscored categories and removes em dashes", () => {
    const result = buildResult(base, ai);
    // (60*25 + 80*20 + 100*25 + 100*15 + 100*15) / 100 = 86
    expect(result.overall).toBe(86);
    expect(result.categories[0].verdict).not.toMatch(/—/);

    const noPhotos = buildResult({ ...base, photos: [] }, { ...ai, photos: null });
    expect(noPhotos.categories[0].score).toBeNull();
    expect(noPhotos.overall).toBeGreaterThan(0);
  });

  it("grades on the published bands", () => {
    expect(gradeFor(90)).toBe("Strong");
    expect(gradeFor(70)).toBe("Good");
    expect(gradeFor(55)).toBe("Needs work");
    expect(gradeFor(20)).toBe("Weak");
  });
});
