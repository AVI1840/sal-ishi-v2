// כל פעולה נבדקת לפני שהיא נרשמת: סוג, טווח, שייכות ומצב. מה שנדחה לא נרשם, לא משנה דבר, ואומר למה.
import { describe, expect, it } from "vitest";
import { SHAPES } from "../src/checks";
import type { Action } from "../src/types";
import { DAY, mk, run } from "./fixture";
import { row, SAMPLES } from "./samples.data";

const finite = (x: unknown): boolean => (typeof x === "number" ? Number.isFinite(x) : x && typeof x === "object" ? Object.values(x).every(finite) : true);
const BAD: unknown[] = [null, -1, 1e12, 5.5, "99:99", "", "zzz", true, [], {}];
/** כל שדה, וגם האיבר הראשון ברשימה או באובייקט, מוחלף בערך פגום */
function* variants(a: Record<string, unknown>): Generator<[string, Record<string, unknown>]> {
  for (const [k, v] of Object.entries(a)) {
    if (k === "t") continue;
    const { [k]: _, ...without } = a;
    yield [`בלי ${k}`, without];
    for (const b of BAD) yield [`${k}=${JSON.stringify(b)}`, { ...a, [k]: b }];
    if (Array.isArray(v) && v.length) for (const b of BAD) yield [`${k}[0]=${JSON.stringify(b)}`, { ...a, [k]: [b, ...v.slice(1)] }];
    else if (v && typeof v === "object") for (const [kk] of Object.entries(v)) for (const b of BAD) yield [`${k}.${kk}=${JSON.stringify(b)}`, { ...a, [k]: { ...v, [kk]: b } }];
  }
  yield ["שדה עודף", { ...a, extra: "טקסט חופשי" }];
}

describe("בדיקת תוכן", () => {
  it("לכל סוג פעולה יש בדיקה ודוגמה", () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(Object.keys(SHAPES).sort());
  });
  it.each(Object.entries(SAMPLES))("%s: דוגמה תקינה מתקבלת, וגרסאות פגומות לא שוברות ולא נרשמות", (_, x) => {
    const w0 = mk();
    const first = run(w0, x.u, structuredClone(x.a));
    expect(first.r.ok ? "ok" : first.r.why, first.r.say).toBe(x.want ?? "ok");
    expect(first.r.say.length).toBeGreaterThan(0);
    for (const [label, a] of variants(x.a as unknown as Record<string, unknown>)) {
      const w = mk();
      const before = JSON.stringify(w);
      const { r, entries } = run(w, x.u, a as unknown as Action);
      if (!r.ok) {
        expect(entries, label).toHaveLength(0);
        expect(JSON.stringify(w), label).toBe(before);
        if (x.a.t !== "view") expect(r.say, label).toMatch(/[א-ת]/);
      } else {
        expect(finite(w), label).toBe(true);
        const kept = entries[0]!.action as unknown as Record<string, unknown>;
        expect(Object.keys(kept), label).not.toContain("extra");
      }
    }
  });
  it.each([
    ["מחיר שלילי", "coord", { ...SAMPLES.svcadd.a, price: -100 }],
    ["קיבולת שלילית", "coord", { ...SAMPLES.svcadd.a, cap: -3 }],
    ["שעה שלא קיימת", "coord", { ...SAMPLES.svcadd.a, hour: "99:99" }],
    ["יום בשבוע שלא קיים", "coord", { ...SAMPLES.svcadd.a, days: [9] }],
    ["אותו יום פעמיים", "coord", { ...SAMPLES.svcadd.a, days: [1, 1] }],
    ["קבוצה בתאריך שעבר", "coord", { ...SAMPLES.svcadd.a, start: DAY - 1 }],
    ["תוקף מסמך לעשר שנים", "hq", { t: "provdoc", id: "v1", doc: "insurance", until: DAY + 3650 }],
    ["יום לא שלם", "comp", { t: "book", pid: "p1", day: DAY + 1.5, k: "call" }],
    ["קבוצה שלא קיימת", "comp", { t: "enroll", pid: "p3", svc: "nope", role: "companion" }],
  ] as const)("נדחה: %s", (_, u, a) => {
    const w = mk();
    const { r, entries } = run(w, u, a as unknown as Action);
    expect(r.ok).toBe(false);
    expect(r.say).toMatch(/[א-ת]/);
    expect(entries).toHaveLength(0);
  });
  it.each([
    ["חזרה של מי שלא בהיעדרות", "coord", { t: "back", comp: "c1" }],
    ["אשפוז שלא דווח", "comp", { t: "hospital", pid: "p1", on: false }],
    ["תשובה להצעה שלא פתוחה", "citizen", { t: "answer", pid: "p1", eid: "e1", yes: true }],
    ["אספקה בלי הזמנה", "vendor", { t: "deliver", pid: "p1", eid: "e1", role: "provider" }],
    ["ביטול אישור שלא ניתן", "hq", { t: "nbcheck", nb: "n2", k: "deal", on: false }],
    ["סגירת אירוע שכבר נסגר", "coord", { t: "caseset", id: "k0", res: "care" }],
    ["קליטה של מי שכבר קיימים", "coord", { t: "import", nb: "n1", file: "f", rows: [{ ...row, ext: "x-1" }], bad: 0 }],
    ["שיבוץ לשכונה אחרת", "hq", { t: "assign", moves: [["p3", "c9"]] }],
    ["קיבולת מתחת לרשומים", "coord", { t: "svcset", id: "s1", cap: 1 }],
    ["תקציב קהילה מעבר ליתרה", "coord", { t: "comm", nb: "n1", sum: 9999999, what: "x" }],
  ] as const)("פעולה שלא משנה דבר נדחית עם סיבה: %s", (_, u, a) => {
    const w = mk();
    const before = JSON.stringify(w);
    const { r, entries } = run(w, u, a as unknown as Action);
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.why).toBe("rule");
    expect(r.say).toMatch(/[א-ת]/);
    expect(entries).toHaveLength(0);
    expect(JSON.stringify(w)).toBe(before);
  });
  it("שדה שלא מוכר לא נרשם ביומן", () => {
    const w = mk();
    const { entries } = run(w, "comp", { t: "view", pid: "p1", note: "מידע חופשי" } as unknown as Action);
    expect(entries[0]!.action).toEqual({ t: "view", pid: "p1" });
  });
});
