import { describe, expect, it } from "vitest";
import { hawaiiTime, ownPage, inquiryNote, isRepeat, mergeProperties, messageFromNote, normalizeMessage, REPEAT_WINDOW_MS } from "./inquiry";

const at = new Date("2026-12-13T17:02:20.000Z");
const now = at.getTime();
const note = (message: string | undefined, msAgo: number, repeat = false) => ({
  body: inquiryNote(
    { formName: "Property Management - General", firstName: "Ana", lastName: "Kai", email: "a@b.co", phone: "808", message },
    { repeat, at },
  ),
  dateAdded: new Date(now - msAgo).toISOString(),
});

describe("inquiry notes", () => {
  it("round-trips the message, including an empty one", () => {
    expect(messageFromNote(note("10 Wailea Ekolu place 804", 0).body)).toBe("10 Wailea Ekolu place 804");
    expect(messageFromNote(note("", 0).body)).toBe("");
    expect(messageFromNote("Called him, no answer")).toBeNull();
    // Notes written before the full-form note still count for repeats.
    expect(messageFromNote("Website inquiry (x)\nProperty or message: 804\nSubmitted: x")).toBe("804");
  });

  it("matches the same property written slightly differently", () => {
    expect(normalizeMessage("10 Wailea Ekolu place 804")).toBe(normalizeMessage("10 Wailea Ekolu Place, unit #804"));
    expect(normalizeMessage("place 804")).not.toBe(normalizeMessage("place 1608"));
  });

  it("is a repeat only for the same message inside 12 hours", () => {
    expect(isRepeat([note("804", 24_000)], "804", now)).toBe(true);
    expect(isRepeat([note("804", 24_000, true)], "804", now)).toBe(true);
    expect(isRepeat([note("1608", 24_000)], "804", now)).toBe(false);
    expect(isRepeat([note("804", REPEAT_WINDOW_MS + 1)], "804", now)).toBe(false);
    expect(isRepeat([note(undefined, 1000)], "", now)).toBe(true);
    expect(isRepeat([{ body: "Website inquiry (x)\nProperty or message: 804" }], "804", now)).toBe(false);
    expect(isRepeat([], "804", now)).toBe(false);
  });
});

describe("full form note", () => {
  it("lists the form, Hawaii date and time, and every question with its answer", () => {
    const body = inquiryNote(
      {
        formName: "Property Management - General", firstName: "Ana", lastName: "Kai", email: "ana@example.com",
        phone: "808-555-0100", message: "Wailea Ekolu 804", smsConsent: false, sourceUrl: "https://management.hawaiivacationhomes.com/management?fbclid=abc",
      },
      { repeat: false, at },
    );
    expect(body).toBe([
      "Website inquiry (Property Management - General)",
      "Form: Property Management - General",
      "Submitted: Sun, Dec 13, 2026, 7:02 AM HST",
      "",
      "First Name: Ana",
      "Last Name: Kai",
      "Email: ana@example.com",
      "Phone: 808-555-0100",
      "Property Address or Message: Wailea Ekolu 804",
      "Agreed to text messages: No",
      "Page: https://management.hawaiivacationhomes.com/management",
      "",
      "Lead source: Direct or unknown",
    ].join("\n"));
  });

  it("writes Hawaii time, which has no daylight saving", () => {
    expect(hawaiiTime(new Date("2026-07-01T22:30:00Z"))).toBe("Wed, Jul 1, 2026, 12:30 PM HST");
  });
});

describe("mergeProperties", () => {
  it("adds a new property on its own line", () => {
    expect(mergeProperties("Wailea Akahi 101", [], "Wailea Alua 202")).toBe("Wailea Akahi 101\nWailea Alua 202");
  });
  it("starts from what the contact already has when the list is empty", () => {
    expect(mergeProperties("", ["Palms at Wailea 1706"], "Kihei Kai Nani 131")).toBe("Palms at Wailea 1706\nKihei Kai Nani 131");
    expect(mergeProperties(undefined, [""], "Kihei Kai Nani 131")).toBe("Kihei Kai Nani 131");
  });
  it("returns null when nothing changes", () => {
    expect(mergeProperties("10 Wailea Ekolu Place # 804", [], "10 wailea ekolu place, unit 804")).toBeNull();
    expect(mergeProperties("Wailea Akahi 101", [], "  ")).toBeNull();
  });
  it("puts a multi-line answer on one line", () => {
    expect(mergeProperties("", [], "Wailea Ekolu\n804")).toBe("Wailea Ekolu 804");
  });
});

describe("ownPage", () => {
  it("keeps only HVH's own https pages, without the query string", () => {
    expect(ownPage("https://management.hawaiivacationhomes.com/management?x=1")).toBe("https://management.hawaiivacationhomes.com/management");
    expect(ownPage("https://hawaiivacationhomes.com/")).toBe("https://hawaiivacationhomes.com/");
    expect(ownPage("https://evil.example/login")).toBeNull();
    expect(ownPage("https://hawaiivacationhomes.com.evil.example/")).toBeNull();
    expect(ownPage("http://hawaiivacationhomes.com/")).toBeNull();
    expect(ownPage("javascript:alert(1)")).toBeNull();
    expect(ownPage("not a url")).toBeNull();
  });
});

import { leadSource, sourceTag, sourceLines } from "./inquiry";
import { cleanAttribution } from "./lead";

describe("lead source", () => {
  it("Facebook ad tags win", () => {
    expect(leadSource({ attribution: { utmSource: "facebook" } })).toBe("facebook");
    expect(leadSource({ attribution: { adClick: true } })).toBe("facebook");
    expect(leadSource({ fbc: "fb.1.1.abc" })).toBe("facebook");
    expect(sourceTag({ attribution: { utmSource: "Instagram" } })).toBe("src-facebook");
  });
  it("search, other site, direct", () => {
    expect(leadSource({ attribution: { referrerHost: "www.google.com" } })).toBe("google");
    expect(leadSource({ attribution: { referrerHost: "example.com" } })).toBe("referral");
    expect(leadSource({})).toBe("direct");
  });
  it("note lines name the campaign and ad", () => {
    const lines = sourceLines({ attribution: { utmSource: "facebook", utmMedium: "paid", utmCampaign: "c1", utmContent: "ad1", adClick: true, landingPath: "/management" } });
    expect(lines).toContain("Lead source: Facebook ad");
    expect(lines).toContain("Campaign: c1");
    expect(lines).toContain("Ad: ad1");
    expect(lines).toContain("Landing page: /management");
  });
  it("the inquiry note ends with the source", () => {
    const body = inquiryNote(
      { formName: "F", firstName: "A", lastName: "B", email: "a@b.co", phone: "1", attribution: { utmSource: "facebook" } },
      { repeat: false, at: new Date("2026-12-18T00:00:00Z") },
    );
    expect(body).toContain("Lead source: Facebook ad");
  });
});

describe("cleanAttribution", () => {
  it("keeps known fields, trims and drops junk", () => {
    expect(cleanAttribution({ utmSource: " facebook\n", evil: "x", adClick: "yes" })).toEqual({
      utmSource: "facebook", utmMedium: undefined, utmCampaign: undefined, utmContent: undefined, adClick: undefined, referrerHost: undefined, landingPath: undefined,
    });
    expect(cleanAttribution({ evil: "x" })).toBeUndefined();
    expect(cleanAttribution("nope")).toBeUndefined();
  });
});
