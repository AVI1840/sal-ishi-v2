// יומן שמור: אותן פעולות נותנות תמיד אותה תוצאה. אם הבדיקה נכשלת, שינוי בכללים שינה את העבר.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { ENGINE, perform, record } from "../src/step";
import type { Action } from "../src/types";
import { empty } from "../src/world";
import journal from "./journal.json";

describe("יומן שמור", () => {
  it("כל פעולה מתקבלת, והמצב בסוף זהה", () => {
    const w = empty(journal.day);
    const users = journal.users as Record<string, User>;
    for (const e of journal.events) {
      expect(e.v).toBeLessThanOrEqual(ENGINE);
      // קידום היום הוא פעולה של המערכת עצמה, ונרשם בלי בדיקת הרשאה, כמו בשרת
      if (e.u === "system") record(w, e.a as unknown as Action);
      else expect(perform(w, users[e.u]!, e.a as unknown as Action), e.a.t).toEqual({ ok: true });
    }
    expect({ people: w.people.length, services: w.services.length, log: w.log.length, points: w.people.reduce((n, p) => n + p.led.reduce((m, l) => m + l[1], 0), 0) }).toEqual(journal.expected.summary);
    expect(createHash("sha256").update(JSON.stringify(w)).digest("hex")).toBe(journal.expected.hash);
  });
});
