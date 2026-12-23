// יומן שמור: אותן פעולות נותנות תמיד אותה תוצאה. אם הבדיקה נכשלת, שינוי בכללים שינה את העבר.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { ENGINE, step, SYSTEM, type Book, type Identity } from "../src/step";
import type { Action } from "../src/types";
import { empty } from "../src/world";
import journal from "./journal.json";

describe("יומן שמור", () => {
  it("כל פעולה מתקבלת, והמצב בסוף זהה", () => {
    const w = empty(journal.day);
    const users = journal.users as Record<string, User>;
    const names = new Map<string, Identity>();
    const book: Book<void> = { who: (x) => names.get(x), record: (_, ids) => ids.forEach((i) => names.set(i.ext, i)) };
    for (const e of journal.events) {
      expect(e.v).toBeLessThanOrEqual(ENGINE);
      // קידום היום הוא פעולה של שעון המערכת, כמו בשרת
      expect(step(w, e.u === "system" ? SYSTEM : users[e.u]!, e.a as unknown as Action, book).ok, e.a.t).toBe(true);
    }
    expect({ people: w.people.length, services: w.services.length, log: w.log.length, points: w.people.reduce((n, p) => n + p.led.reduce((m, l) => m + l[1], 0), 0) }).toEqual(journal.expected.summary);
    expect(createHash("sha256").update(JSON.stringify(w)).digest("hex")).toBe(journal.expected.hash);
  });
});
