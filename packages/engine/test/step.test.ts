import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { checkFile, sample } from "../src/intake";
import { ENGINE, step, SYSTEM, type Book, type Entry, type Identity } from "../src/step";
import type { Action } from "../src/types";
import { empty } from "../src/world";

const hq: User = { id: "hq", name: "מטה", role: "ops", hq: true };
const vendor: User = { id: "v", name: "מפעיל", role: "provider", prov: "מפעיל א" };
const add = { t: "nbadd", name: "שכונה א", n: 60, opens: 30, lang: "עברית" } as const;

/** יומן בזיכרון, כמו זה שהדפדפן והשרת נותנים לשלב */
function book(practice = false) {
  const entries: Entry[] = [];
  const names = new Map<string, Identity>();
  const b: Book<void> = { practice, who: (x) => names.get(x), record: (e, ids) => { entries.push(e); for (const i of ids) names.set(i.ext, i); } };
  return { b, entries };
}

describe("שלב אחד לכל פעולה", () => {
  it("פעולה מותרת: מתבצעת, ונרשמת עם מי, מתי, גרסת מנוע וגרסת כללים", () => {
    const w = empty(7);
    const { b, entries } = book();
    expect(step(w, hq, add, b).ok).toBe(true);
    expect(w.nbs).toHaveLength(1);
    expect(entries).toEqual([{ actor: "hq", role: "ops", day: 7, engine: ENGINE, rules: w.rules.version, action: add }]);
  });
  it("פעולה בלי הרשאה: לא משנה דבר ולא נרשמת", () => {
    const w = empty(0);
    const { b, entries } = book();
    const before = JSON.stringify(w);
    expect(step(w, vendor, add, b)).toMatchObject({ ok: false, why: "denied", say: expect.stringMatching(/[א-ת]/) });
    expect(JSON.stringify(w)).toBe(before);
    expect(entries).toEqual([]);
  });
  it("רישום שנכשל לא משנה דבר", () => {
    const w = empty(0);
    const before = JSON.stringify(w);
    expect(() => step(w, hq, add, { who: () => undefined, record: () => { throw new Error("full"); } })).toThrow("full");
    expect(JSON.stringify(w)).toBe(before);
  });
  it("כשהרישום ממתין למסד, הפעולה מתבצעת רק אחריו", async () => {
    const w = empty(0);
    let done = () => {};
    const r = step(w, hq, add, { who: () => undefined, record: () => new Promise<void>((ok) => (done = ok)) });
    expect(w.nbs).toHaveLength(0);
    done();
    expect((await r).ok).toBe(true);
    expect(w.nbs).toHaveLength(1);
  });
  it("קליטת קובץ: שמות וטלפונים לא נכנסים לרישום, ונשארים בתיק", () => {
    const w = empty(0);
    const { b, entries } = book();
    step(w, hq, add, b);
    const rows = checkFile(w, sample("x", 5)).lines.flatMap((l) => (l.ok ? [l.ok] : []));
    step(w, hq, { t: "import", nb: w.nbs[0]!.id, file: "f", rows, bad: 0 }, b);
    const kept = JSON.stringify(entries[1]!.action);
    for (const r of rows) for (const x of [r.first + " ", r.phone]) expect(kept).not.toContain(x);
    expect((entries[1]!.action as Extract<Action, { t: "import" }>).rows.every((r) => !r.first && !r.last && !r.phone)).toBe(true);
    expect(w.people.map((p) => [p.first, p.phone])).toEqual(rows.map((r) => [r.first, r.phone]));
  });
  it("רק שעון המערכת מקדם יום. בנתוני תרגול גם המטה", () => {
    const tick = { t: "tick", days: 1 } as const;
    const w = empty(0);
    expect(step(w, hq, tick, book().b).ok).toBe(false);
    expect(step(w, { ...SYSTEM }, tick, book().b).ok).toBe(false);
    expect(step(w, SYSTEM, tick, book().b).ok).toBe(true);
    expect(step(w, hq, tick, book(true).b).ok).toBe(true);
    expect(w.day).toBe(2);
  });
  it("המסכים והשרת לא עוקפים את השלב: אין קריאה ישירה ל-apply או ל-may, ובשני הצדדים קוראים ל-step", () => {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const files = ["apps/sal/src", "apps/server/src"].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(d, f)));
    expect(files.length).toBeGreaterThan(20);
    const bypass = files.filter((f) => /import\s*\{[^}]*\b(apply|may)\b[^}]*\}\s*from\s*"@sal-ishi\//.test(fs.readFileSync(path.join(root, f), "utf8")));
    expect(bypass).toEqual([]);
    for (const f of ["apps/sal/src/practice.ts", "apps/server/src/service.ts"]) expect(fs.readFileSync(path.join(root, f), "utf8"), f).toMatch(/\bstep\(/);
  });
  it("אין במנוע דמויות, שמות בדויים או סימולציה", () => {
    const dir = fileURLToPath(new URL("../src", import.meta.url));
    const text = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    // "איכות חיים" הוא מושג בסל, ולא השם
    expect([/HAIM|RONIT/, /(?<!איכות )חיים(?![א-ת])/, /רונית/, /COMP_NAMES|makePeople|guided/].filter((x) => x.test(text))).toEqual([]);
  });
});
