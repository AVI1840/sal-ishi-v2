// הודעות יוצאות: תזכורת נשלחת לספק, ופעולה פנימית של ניהול ספקים לא נשלחת.
import { describe, expect, it } from "vitest";
import { outgoing } from "../src/messages";

describe("הודעה לספק", () => {
  it("תזכורת נשלחת, וסימון פנימי לא", () => {
    const w = {} as never;
    expect(outgoing(w, { t: "nag", key: "k", who: "ספק", text: "חסר דיווח" })).toEqual([{ kind: "provider", to: "ספק", text: "חסר דיווח" }]);
    for (const did of ["check", "talk", "grow"] as const) expect(outgoing(w, { t: "nag", key: "k", who: "ספק", text: "פרטים", did })).toEqual([]);
  });
});
