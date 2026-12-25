// בהדגמה, אישור של חודש לא מתוארך לפני שהחודש נגמר, ולא אחרי היום. בכל יום בשנה.
import { describe, expect, it } from "vitest";
import { monthEnd } from "@sal-ishi/engine/util";
import { world } from "@sal-ishi/practice/today";

describe("תאריכי אישור בהדגמה", () => {
  it.each(["2026-12-28", "2027-01-01", "2027-01-03", "2027-02-02", "2027-03-05"])("%s", (date) => {
    const w = world(new Date(`${date}T10:00:00`));
    const approved = Object.entries(w.ops.pay);
    expect(approved.length).toBeGreaterThan(0);
    for (const [k, x] of approved) {
      const month = Number(k.split("|")[0]);
      expect(x.day, k).toBeGreaterThanOrEqual(monthEnd(month));
      expect(x.day, k).toBeLessThanOrEqual(w.day);
    }
  });
});
