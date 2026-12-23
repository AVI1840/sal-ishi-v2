// יומן שמור. אותן פעולות נותנות תמיד אותה תוצאה, גם אחרי שינוי בקוד.
// כשהבדיקה נכשלת, הקוד החדש משנה את העבר. לא מעדכנים את הקובץ: מעלים את ENGINE, ומשאירים את ההתנהגות הישנה לאירועים שנרשמו בגרסה קודמת.
import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { empty } from "../src/rules";
import { ENGINE, redo, type Event, type Identity } from "../src/step";

interface Saved { start: number; names: Identity[]; events: Event[]; /** טביעת אצבע של המצב אחרי כל עשרה אירועים ובסוף */ prints: Record<string, string> }
const saved = JSON.parse(fs.readFileSync(new URL("./journal.json", import.meta.url), "utf8")) as Saved;
const print = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const run = () => {
  const w = empty(saved.start);
  const names = new Map(saved.names.map((x) => [x.ext, x]));
  const out: Record<string, string> = {};
  saved.events.forEach((e, i) => {
    redo(w, e.action, (x) => names.get(x));
    if ((i + 1) % 10 === 0 || i === saved.events.length - 1) out[i + 1] = print(w);
  });
  return { w, out };
};

describe("יומן שמור", () => {
  it("נותן בדיוק את התוצאה שנשמרה", () => expect(run().out).toEqual(saved.prints));
  it("פעמיים ברצף: אותה תוצאה", () => expect(print(run().w)).toBe(print(run().w)));
  it("לכל אירוע יש גרסת מנוע, ואף גרסה לא מאוחרת מהנוכחית", () => {
    for (const e of saved.events) { expect(Number.isInteger(e.engine)).toBe(true); expect(e.engine).toBeLessThanOrEqual(ENGINE); }
  });
  it("עובר את הדרך המלאה: הקמה, קליטה, ליווי, נוכחות, הקפאה ותשלום", () => {
    const ts = new Set(saved.events.map((e) => e.action.t));
    for (const t of ["nbadd", "prov", "provdoc", "svcadd", "compadd", "import", "assign", "nbcheck", "nbopen", "tick", "welcome", "enroll", "talk", "propose", "answer", "cancel", "roll", "noanswer", "hospital", "measure", "swap", "deliver", "disc", "reqset", "away", "decide", "rules", "pay", "payref"]) expect(ts.has(t as Event["action"]["t"]), t).toBe(true);
    const { w } = run();
    expect(Object.values(w.ops.pay).some((p) => p.st === "paid" && p.sum > 0)).toBe(true);
  });
});
