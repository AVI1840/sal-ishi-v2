import { describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { date, wd } from "../src/util";

const today = (w: { day: number }) => date(w.day).toISOString().slice(0, 10);

describe("נתוני תרגול לפי יום הביקור", () => {
  it.each([["2026-12-23T10:00:00", "2026-12-23"], ["2027-05-10T10:00:00", "2027-05-10"], ["2027-05-09T10:00:00", "2027-05-09"]])("ביום %s היום הוא %s, ויש מפגשים", (now, want) => {
    const w = world(new Date(now));
    expect(today(w)).toBe(want);
    expect(w.real).toBe(true);
    expect(w.services.some((s) => !s.status && s.opened <= w.day && s.days.includes(wd(w.day)))).toBe(true);
    expect(w.people.length).toBeGreaterThan(900);
  });
  it("בשבת מוצג יום חמישי", () => {
    expect(today(world(new Date("2026-12-26T10:00:00")))).toBe("2026-12-24");
  });
  it("אין בנתוני התרגול סיפור כתוב", () => {
    const w = world(new Date("2026-12-23T10:00:00"));
    expect(w.people.some((p) => p.first === "חיים" && p.last === "כ" && p.age === 78)).toBe(false);
  });
});
