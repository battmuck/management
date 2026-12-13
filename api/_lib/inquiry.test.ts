import { describe, expect, it } from "vitest";
import { inquiryNote, isRepeat, messageFromNote, normalizeMessage, REPEAT_WINDOW_MS } from "./inquiry";

const at = new Date("2026-12-13T17:02:20.000Z");
const now = at.getTime();
const note = (message: string | undefined, msAgo: number, repeat = false) => ({
  body: inquiryNote({ formName: "Property Management - General", message, repeat, at }),
  dateAdded: new Date(now - msAgo).toISOString(),
});

describe("inquiry notes", () => {
  it("round-trips the message, including an empty one", () => {
    expect(messageFromNote(note("10 Wailea Ekolu place 804", 0).body)).toBe("10 Wailea Ekolu place 804");
    expect(messageFromNote(note("", 0).body)).toBe("");
    expect(messageFromNote("Called him, no answer")).toBeNull();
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
