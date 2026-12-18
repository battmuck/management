import { describe, expect, it } from "vitest";
import { hawaiiTime, inquiryNote, isRepeat, mergeProperties, messageFromNote, normalizeMessage, REPEAT_WINDOW_MS } from "./inquiry";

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
  it("lists the form, Hawaii date and time, then every field in form order with its answer", () => {
    const body = inquiryNote(
      {
        formName: "Property Management - General", firstName: "Ana", lastName: "Kai", email: "ana@example.com",
        phone: "808-555-0100", message: "Wailea Ekolu 804", smsConsent: false,
      },
      { repeat: false, at },
    );
    expect(body).toBe([
      "Property Management - General form",
      "Submitted: Dec 13, 2026, 7:02 am",
      "First Name: Ana",
      "Last Name: Kai",
      "Email: ana@example.com",
      "Phone: 808-555-0100",
      "Property Address or Message: Wailea Ekolu 804",
      "Text message consent: No",
    ].join("\n"));
  });

  it("marks a repeat on the first line", () => {
    expect(note("804", 0, true).body.split("\n")[0]).toBe("Property Management - General form (repeat, no new alert sent)");
  });

  it("writes plain Hawaii time, which has no daylight saving", () => {
    expect(hawaiiTime(new Date("2026-07-01T22:30:00Z"))).toBe("Jul 1, 2026, 12:30 pm");
    expect(hawaiiTime(new Date("2026-12-18T00:47:45Z"))).toBe("Dec 17, 2026, 2:47 pm");
  });

  it("does not treat a team member's own note as an inquiry", () => {
    expect(messageFromNote("Called him. Property Address or Message: n/a")).toBeNull();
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

