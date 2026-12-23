// יומן שמור של הפעולות החדשות: דיווח, תיקון, אישור, העברה, הסכם ואשפוז. אותן פעולות נותנות תמיד אותה תוצאה.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { redo } from "../src/step";
import type { Action } from "../src/types";
import { mk } from "./fixture";
import journal from "./journal2.json";

describe("יומן שמור של הפעולות החדשות", () => {
  it("נבנה מחדש מהיומן לאותה תוצאה", () => {
    const w = mk();
    w.services = w.services.filter((s) => s.id === "s1");
    for (const p of w.people) p.enr = p.enr.filter((e) => e.svc === "s1").map((e) => ({ ...e, att: [] }));
    for (const e of journal.events) {
      w.day = e.day;
      redo(w, { actor: e.actor, engine: e.engine, action: e.action as Action }, () => undefined);
    }
    expect(createHash("sha256").update(JSON.stringify({ people: w.people, ops: w.ops, services: w.services })).digest("hex")).toBe(journal.hash);
  });
});
