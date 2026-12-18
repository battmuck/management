import { describe, it, expect } from "vitest";
import { parseVisit, mergeVisit } from "./attribution";

const DAY = 24 * 60 * 60 * 1000;
const host = "management.hawaiivacationhomes.com";

describe("parseVisit", () => {
  it("reads the Facebook ad tags", () => {
    const v = parseVisit("?fbclid=abc&utm_source=facebook&utm_medium=paid&utm_campaign=hvh-remarketing-owner-leads&utm_content=01-should-be-earning", "", host, "/management", 1);
    expect(v).toMatchObject({ utmSource: "facebook", utmMedium: "paid", utmCampaign: "hvh-remarketing-owner-leads", utmContent: "01-should-be-earning", adClick: true, landingPath: "/management" });
  });
  it("keeps an outside referrer host only", () => {
    expect(parseVisit("", "https://www.google.com/search?q=x", host, "/", 1).referrerHost).toBe("www.google.com");
    expect(parseVisit("", "https://hawaiivacationhomes.com/", host, "/", 1).referrerHost).toBeUndefined();
    expect(parseVisit("", "not a url", host, "/", 1).referrerHost).toBeUndefined();
  });
});

describe("mergeVisit", () => {
  const ad = parseVisit("?utm_source=facebook", "", host, "/management", 0);
  const plain = (at: number) => parseVisit("", "", host, "/management", at);
  it("a later plain visit does not erase an ad visit", () => {
    expect(mergeVisit(ad, plain(2 * DAY))).toBe(ad);
  });
  it("an ad visit replaces what was stored", () => {
    const newer = parseVisit("?fbclid=z", "", host, "/management", 5);
    expect(mergeVisit(ad, newer)).toBe(newer);
  });
  it("an old stored visit is replaced after 30 days", () => {
    const later = plain(31 * DAY);
    expect(mergeVisit(ad, later)).toBe(later);
  });
});
