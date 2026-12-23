import { gaps } from "../src/ops";
import { queue } from "../src/triage";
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

describe("נתוני התרגול נראים כמו מערכת שמטפלים בה", () => {
  // שבוע שלם: ראשון עד שבת
  it.each(["20", "21", "22", "23", "24", "25", "26"])("ביום %s.12 יש עבודה להיום, ומעט איחורים", (d) => {
    const w = world(new Date(`2026-12-${d}T10:00:00`));
    for (const c of w.comps) {
      const late = queue(w, c.id).filter((i) => i.due < w.day);
      expect(late.length, `${c.id} איחורים`).toBeLessThanOrEqual(3);
    }
    expect(queue(w, "pz-c0").filter((i) => i.due <= w.day).length, "שיחות להיום").toBeGreaterThanOrEqual(3);
    expect(gaps(w, w.day - 7, w.day).length, "מפגשים בלי דיווח").toBeLessThanOrEqual(2);
  }, 30_000);
});
