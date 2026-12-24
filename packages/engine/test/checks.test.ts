// כל פעולה נבדקת לפני שהיא נרשמת: סוג, טווח, שייכות ומצב. מה שנדחה לא נרשם, לא משנה דבר, ואומר למה.
import { describe, expect, it } from "vitest";
import { SHAPES } from "../src/checks";
import type { Action } from "../src/types";
import { monthStart } from "../src/util";
import { DAY, mk, run, type Uid } from "./fixture";

type Kind = Action["t"];
type Sample = { u: Uid; a: Action; want?: "denied" | "rule" };
const row = { ext: "y-1", first: "חדש", last: "בדוי", g: "f", age: 80, level: 2, lang: "עברית", phone: "0500000000", alone: false, mobility: "walk" } as const;

const SAMPLES: Record<Kind, Sample> = {
  tick: { u: "hq", a: { t: "tick", days: 1 } },
  enroll: { u: "comp", a: { t: "enroll", pid: "p3", svc: "s2", role: "companion" } },
  limit: { u: "comp", a: { t: "limit", pid: "p1", st: "ask" } },
  leave: { u: "citizen", a: { t: "leave", pid: "p1", eid: "e1", role: "citizen" } },
  cancel: { u: "citizen", a: { t: "cancel", pid: "p1", eid: "e1", day: DAY + 7, role: "citizen" } },
  answer: { u: "citizen", a: { t: "answer", pid: "p1", eid: "e2", yes: true } },
  swap: { u: "citizen", a: { t: "swap", pid: "p1", eid: "e1", svc: "s2", role: "citizen" } },
  prefs: { u: "citizen", a: { t: "prefs", pid: "p1", prefs: { when: "am" }, role: "citizen" } },
  felt: { u: "citizen", a: { t: "felt", pid: "p1", eid: "e1", day: DAY - 7, v: 2 } },
  book: { u: "comp", a: { t: "book", pid: "p1", day: DAY + 1, k: "call" } },
  case: { u: "comp", a: { t: "case", nb: "n1", k: "fall", role: "companion", pid: "p1" } },
  caseset: { u: "coord", a: { t: "caseset", id: "k1", res: "care" } },
  deliver: { u: "vendor", a: { t: "deliver", pid: "p1", eid: "e3", role: "provider" } },
  svcoff: { u: "vendor", a: { t: "svcoff", svc: "s1", day: DAY + 7, role: "provider" } },
  callback: { u: "citizen", a: { t: "callback", pid: "p1" } },
  goals: { u: "citizen", a: { t: "goals", pid: "p1", goals: ["people"], barriers: ["fall"], role: "citizen" } },
  family: { u: "citizen", a: { t: "family", pid: "p1", on: false } },
  noanswer: { u: "comp", a: { t: "noanswer", pid: "p1" } },
  talk: { u: "comp", a: { t: "talk", pid: "p1", note: "", barriers: [], fixes: [{ k: "remind", svc: "s1" }], consent: "voice" } },
  dismiss: { u: "comp", a: { t: "dismiss", pid: "p1", tpl: "art", why: "לא רוצה" } },
  asked: { u: "comp", a: { t: "asked", pid: "p1", tpl: "art" } },
  propose: { u: "comp", a: { t: "propose", pid: "p3", svc: "s2" } },
  measure: { u: "comp", a: { t: "measure", pid: "p1", a: [1, 1, 1, 1, 1, 1] } },
  review: { u: "comp", a: { t: "review", pid: "p1", res: "adapt", why: "x" } },
  track: { u: "comp", a: { t: "track", pid: "p1", k: "full" } },
  stage: { u: "comp", a: { t: "stage", pid: "p1", n: 2 } },
  spent: { u: "comp", a: { t: "spent", pid: "p1", k: "call", min: 15 } },
  exit: { u: "comp", a: { t: "exit", pid: "p3", why: "moved" } },
  disc: { u: "comp", a: { t: "disc", pid: "p1", pct: 10, why: "x" } },
  appeal: { u: "comp", a: { t: "appeal", pid: "p1", why: "x", role: "companion" } },
  meal: { u: "comp", a: { t: "meal", pid: "p1", why: "x" } },
  contrib: { u: "comp", a: { t: "contrib", pid: "p1", what: "led" } },
  suggest: { u: "comp", a: { t: "suggest", nb: "n1", name: "חוג חדש", tpl: "new", note: "" } },
  welcome: { u: "comp", a: { t: "welcome", pid: "p3", goals: ["people"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "phone" } },
  roll: { u: "vendor", a: { t: "roll", svc: "s1", came: ["e1"] }, want: "denied" },
  pay: { u: "fin", a: { t: "pay", month: 0, prov: "מפעיל א", sum: 1 }, want: "denied" },
  payref: { u: "fin", a: { t: "payref", month: 0, prov: "מפעיל א", ok: true, ref: "1" }, want: "denied" },
  decide: { u: "state", a: { t: "decide", key: "open|n1|art", choice: "later" } },
  rules: { u: "state", a: { t: "rules", rules: { caseload: 70 }, label: "תקן" } },
  view: { u: "comp", a: { t: "view", pid: "p1" } },
  import: { u: "coord", a: { t: "import", nb: "n1", file: "f.csv", rows: [{ ...row }], bad: 0 } },
  reqset: { u: "hq", a: { t: "reqset", id: "r1", ok: true } },
  sugset: { u: "coord", a: { t: "sugset", id: "u1", res: "committee", why: "" } },
  comm: { u: "coord", a: { t: "comm", nb: "n1", sum: 10, what: "כיבוד" } },
  compend: { u: "coord", a: { t: "compend", comp: "c2" } },
  assign: { u: "coord", a: { t: "assign", moves: [["p3", "c2"]] } },
  compadd: { u: "coord", a: { t: "compadd", nb: "n1", name: "מלווה ד" } },
  away: { u: "coord", a: { t: "away", comp: "c1", until: DAY + 3, cover: "c2" } },
  back: { u: "coord", a: { t: "back", comp: "c3" } },
  prov: { u: "hq", a: { t: "prov", name: "מפעיל חדש" } },
  provdoc: { u: "hq", a: { t: "provdoc", id: "v1", doc: "insurance", until: DAY + 100 } },
  svcadd: { u: "coord", a: { t: "svcadd", nb: "n1", tpl: "art", provider: "מפעיל א", days: [1], hour: "10:00", place: "חדר 2", walk: 5, cap: 12, start: DAY + 7 } },
  svcset: { u: "coord", a: { t: "svcset", id: "s2", cap: 30 } },
  edit: { u: "comp", a: { t: "edit", pid: "p2", phone: "0527654321" } },
  catalog: { u: "hq", a: { t: "catalog", rows: [{ code: "T1", name: "פילאטיס", cat: "health_function", kind: "group", price: 40, cap: 10, body: true, classes: false }] } },
  svcmove: { u: "coord", a: { t: "svcmove", id: "s1", from: DAY + 7, hour: "11:00", place: "מתנ״ס", provider: "מפעיל א" } },
  hospital: { u: "comp", a: { t: "hospital", pid: "p1", on: true } },
  nag: { u: "coord", a: { t: "nag", key: "k", who: "מפעיל א", text: "תזכורת" } },
  nbadd: { u: "hq", a: { t: "nbadd", name: "שכונה ג", n: 100, opens: DAY + 60, lang: "עברית" } },
  nbcheck: { u: "hq", a: { t: "nbcheck", nb: "n2", k: "deal", on: true } },
  nbopen: { u: "hq", a: { t: "nbopen", nb: "n2" }, want: "rule" },
  report: { u: "vendor", a: { t: "report", svc: "s1", day: DAY, n: 2, came: ["e1", "e4"], guests: 0 } },
  fix: { u: "coord", a: { t: "fix", svc: "s1", day: DAY - 7, rev: 0, n: 2, came: ["e1", "e4"], guests: 0, why: "טעות" } },
  fixask: { u: "vendor", a: { t: "fixask", svc: "s1", day: DAY - 7, n: 0, came: [], guests: 0, why: "טעות" } },
  fixset: { u: "coord", a: { t: "fixset", id: "f1", ok: true, why: "" } },
  guest: { u: "comp", a: { t: "guest", svc: "s1", day: DAY, pid: "p3" }, want: "rule" },
  approve: { u: "fin", a: { t: "approve", month: monthStart(DAY - 31), prov: "מפעיל א", sum: 0 }, want: "rule" },
  verify: { u: "comp", a: { t: "verify", pid: "p1", eid: "e1", svc: "s1", day: DAY - 90, came: true }, want: "rule" },
  verifyset: { u: "coord", a: { t: "verifyset", pid: "p1", eid: "e1", svc: "s1", day: DAY - 7, res: "stands", why: "נבדק" }, want: "rule" },
  transfer: { u: "fin2", a: { t: "transfer", month: monthStart(DAY - 31), prov: "מפעיל א", ok: true, ref: "1" }, want: "rule" },
};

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
