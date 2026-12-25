// הדוכן מציג את תוצאות התוכנית מאותם נתונים שמסך המדינה מציג, כדי שבהצגה יהיה מספר אחד.
import { describe, expect, it } from "vitest";
import { results, world } from "@sal-ishi/practice/today";
import { beforeAfter } from "../src/goals";
import { EPOCH } from "../src/util";

describe("תוצאות התוכנית בדוכן", () => {
  it("אותם מספרים כמו במסך המדינה, גם כשהסיפור של הדוכן טעון, והתאריך לא זז", async () => {
    const now = new Date("2026-12-28T10:00:00");
    // כמו במערכת: בלי הסיפור
    const system = beforeAfter(world(now));
    // כמו בדוכן: הסיפור טעון
    const { create } = await import("@sal-ishi/practice/story");
    create();
    const was = EPOCH;
    const later = new Date("2027-01-12T10:00:00");
    expect(results(now)).toEqual(system);
    results(later);
    expect(EPOCH).toBe(was);
    expect(system.rows.length).toBe(6);
  }, 60_000);
});
