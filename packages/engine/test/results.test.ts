// הדוכן מציג את תוצאות התוכנית מאותם נתונים שמסך המדינה מציג, כדי שבהצגה יהיה מספר אחד.
import { describe, expect, it } from "vitest";
import { create } from "@sal-ishi/practice/story";
import { results, world } from "@sal-ishi/practice/today";
import { beforeAfter } from "../src/goals";
import { EPOCH, setEpoch } from "../src/util";

describe("תוצאות התוכנית בדוכן", () => {
  it("אותם מספרים כמו במסך המדינה, והתאריך של הדוכן לא זז", () => {
    create();
    const was = EPOCH;
    const now = new Date("2027-01-12T10:00:00");
    const got = results(now);
    expect(EPOCH).toBe(was);
    expect(got).toEqual(beforeAfter(world(now)));
    expect(got.rows.length).toBe(6);
    setEpoch(was);
  }, 60_000);
});
