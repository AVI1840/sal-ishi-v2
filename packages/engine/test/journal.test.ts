// יומן שמור: אותן פעולות נותנות תמיד אותה תוצאה. אם הבדיקה נכשלת, שינוי בכללים שינה את העבר.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { split, type User } from "../src/access";
import { ENGINE, redo, SYSTEM, type Identity } from "../src/step";
import type { Action } from "../src/types";
import { empty } from "../src/world";
import journal from "./journal.json";

describe("יומן שמור", () => {
  // יומן ישן נבנה מחדש כמו שהשרת טוען אותו: בלי לבדוק שוב, לפי מי שביצע ובגרסה שנרשמה
  it("המצב בסוף זהה", () => {
    const w = empty(journal.day);
    const users = journal.users as Record<string, User>;
    const names = new Map<string, Identity>();
    for (const e of journal.events) {
      expect(e.v).toBeLessThanOrEqual(ENGINE);
      const u = e.u === "system" ? SYSTEM : users[e.u]!;
      const { a: action, ids } = split(e.a as unknown as Action);
      for (const i of ids) names.set(i.ext, i);
      redo(w, { actor: u.id, engine: e.v, action }, (x) => names.get(x));
    }
    expect({ people: w.people.length, services: w.services.length, log: w.log.length, points: w.people.reduce((n, p) => n + p.led.reduce((m, l) => m + l[1], 0), 0) }).toEqual(journal.expected.summary);
    expect(createHash("sha256").update(JSON.stringify(w)).digest("hex")).toBe(journal.expected.hash);
  });
});
