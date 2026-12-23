// חשבון שאושר קפוא, שני אנשים לתשלום, ותשלום רק על ימים שיש בהם הסכם.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { priceOf, ptsOf } from "../src/core";
import { payments } from "../src/ops";
import type { Action, World } from "../src/types";
import { monthEnd, monthStart, wd } from "../src/util";
import { DAY, enr, mk, run, type Uid } from "./fixture";

/** חודש שלם אחרי חודש הפתיחה, כדי שיהיו בו כמה מפגשים */
const M = monthStart(monthEnd(DAY));
const NEXT = monthEnd(M);
const AFTER = monthEnd(NEXT);
const DAYS = Array.from({ length: NEXT - M }, (_, i) => M + i).filter((d) => wd(d) === wd(DAY));

const ok = (w: World, u: Uid, a: Action) => { const { r } = run(w, u, a); expect(r.ok ? "" : r.say, `${u} ${a.t}`).toBe(""); return r.say; };
const no = (w: World, u: Uid, a: Action, say: RegExp) => {
  const before = JSON.stringify(w);
  const { r, entries } = run(w, u, a);
  expect(r.ok, a.t).toBe(false);
  expect(r.say).toMatch(say);
  expect(entries).toHaveLength(0);
  expect(JSON.stringify(w)).toBe(before);
};
const row = (w: World, month = M, prov = "מפעיל א") => payments(w, month).find((r) => r.prov === prov)!;
const approve = (w: World, month = M, x: Partial<Extract<Action, { t: "approve" }>> = {}): Action => ({ t: "approve", month, prov: "מפעיל א", sum: row(w, month)?.due ?? 0, ...x });
const transfer = (month = M, good = true, ref = "A-1"): Action => ({ t: "transfer", month, prov: "מפעיל א", ok: good, ref });
const report = (w: World, day: number, came: string[], u: Uid = "vendor", svc = "s1") => {
  const today = w.day;
  w.day = day;
  ok(w, u, { t: "report", svc, day, n: came.length, came, guests: 0, ...(u === "vendor" || u === "vendor2" ? {} : { why: "נרשם בטלפון" }) });
  w.day = today;
};
const fix = (w: World, day: number, came: string[]) => ok(w, "coord", { t: "fix", svc: "s1", day, rev: w.ops.ses![`s1|${day}`]!.rev, n: came.length, came, guests: 0, why: "תיקון" });

/** שני אנשים בקבוצה אחת, כל מפגשי החודש דווחו, והיום בחודש שאחרי */
function month(skip = 0): World {
  const w = mk();
  w.services = w.services.filter((s) => s.id === "s1");
  for (const p of w.people) p.enr = p.enr.filter((e) => e.svc === "s1").map((e) => ({ ...e, att: [] }));
  for (const d of DAYS.slice(skip)) report(w, d, ["e1", "e4"]);
  w.day = NEXT + 2;
  return w;
}
const per = (w: World) => priceOf(w.services[0]!);

describe("אישור", () => {
  it("נשמרים הסכום, השורות עד רמת מפגש, המאשר והיום", () => {
    const w = month();
    const due = row(w).due;
    expect(due).toBe(DAYS.length * 2 * ptsOf(w.services[0]!));
    ok(w, "fin", approve(w));
    const paid = w.ops.pay[`${M}|מפעיל א`]!;
    expect(paid).toMatchObject({ sum: due, by: "fin", day: NEXT + 2 });
    expect(paid.lines![0]!.days.map((x) => x.day)).toEqual(DAYS);
    expect(paid.lines![0]!.days[0]).toMatchObject({ came: 2, sum: 2 * ptsOf(w.services[0]!) });
  });
  it("סכום אחר ממה שמוצג לא מאושר", () => {
    const w = month();
    no(w, "fin", approve(w, M, { sum: row(w).due + per(w) }), /הסכום השתנה/);
  });
  it("חודש פתוח, מפגש בלי דיווח ובקשת תיקון פתוחה חוסמים", () => {
    const open = month();
    open.day = NEXT - 1;
    no(open, "fin", approve(open), /עוד פתוח/);
    const gap = month(1);
    no(gap, "fin", approve(gap), /חסר דיווח על מפגש אחד/);
    const asked = month();
    asked.day = DAYS.at(-1)! + 1;
    ok(asked, "vendor", { t: "fixask", svc: "s1", day: DAYS.at(-1)!, n: 1, came: ["e1"], guests: 0, why: "טעות" });
    asked.day = NEXT + 2;
    no(asked, "fin", approve(asked), /בקשת תיקון/);
  });
  it("מי שדיווח, תיקן או אישר תיקון בחשבון לא מאשר אותו", () => {
    const said = /דיווח או תיקן/;
    const reported = month(1);
    report(reported, DAYS[0]!, ["e1"], "hq");
    no(reported, "hq", approve(reported), said);
    const fixed = month();
    ok(fixed, "hq", { t: "fix", svc: "s1", day: DAYS[0]!, rev: 1, n: 1, came: ["e1"], guests: 0, why: "תיקון" });
    no(fixed, "hq", approve(fixed), said);
    const allowed = month();
    allowed.day = DAYS.at(-1)! + 1;
    ok(allowed, "vendor", { t: "fixask", svc: "s1", day: DAYS.at(-1)!, n: 1, came: ["e1"], guests: 0, why: "טעות" });
    ok(allowed, "hq", { t: "fixset", id: allowed.ops.asks!.at(-1)!.id, ok: true, why: "" });
    allowed.day = NEXT + 2;
    no(allowed, "hq", approve(allowed), said);
    ok(allowed, "fin", approve(allowed));
  });
  it("רק בקרה כספית ומטה, ופעמיים לא", () => {
    const w = month();
    for (const u of ["coord", "vendor", "comp", "state", "prof", "citizen"] as const) expect(run(w, u, approve(w)).r.ok, u).toBe(false);
    ok(w, "fin", approve(w));
    no(w, "fin2", approve(w), /כבר אושר/);
  });
});

describe("העברה", () => {
  it("מי שאישר לא רושם את ההעברה", () => {
    const w = month();
    ok(w, "fin", approve(w));
    no(w, "fin", transfer(), /מי שאישר/);
    ok(w, "fin2", transfer());
    expect(w.ops.pay[`${M}|מפעיל א`]).toMatchObject({ st: "paid", ref: "A-1", refBy: "fin2" });
    no(w, "fin2", transfer(), /כבר נרשם/);
  });
  it("בלי אישור או בלי אסמכתה אין מה לרשום", () => {
    const w = month();
    no(w, "fin2", transfer(), /עוד לא אושר/);
    ok(w, "fin", approve(w));
    no(w, "fin2", transfer(M, true, "  "), /אסמכתה/);
  });
  it("העברה שחזרה: מאשרים שוב את אותו סכום", () => {
    const w = month();
    ok(w, "fin", approve(w));
    const sum = w.ops.pay[`${M}|מפעיל א`]!.sum;
    ok(w, "fin2", transfer(M, false, "חשבון סגור"));
    fix(w, DAYS[0]!, ["e1"]);
    expect(row(w).due).toBe(sum);
    no(w, "fin", approve(w, M, { sum: sum - per(w) }), /הסכום השתנה/);
    ok(w, "fin", approve(w));
    expect(w.ops.pay[`${M}|מפעיל א`]).toMatchObject({ sum });
    expect(w.ops.pay[`${M}|מפעיל א`]!.st).toBeUndefined();
  });
});

describe("חשבון שאושר קפוא", () => {
  it("תיקון או שינוי מחיר לא משנים אותו, וההפרש עובר לחשבון הבא עם חודש המקור", () => {
    const w = month();
    ok(w, "fin", approve(w));
    const sum = row(w).due;
    fix(w, DAYS[0]!, ["e1"]);
    w.services[0]!.price = 999;
    expect(row(w).due).toBe(sum);
    expect(row(w).lines[0]!.sum).toBe(sum);
    const next = row(w, NEXT);
    expect(next.adj).toEqual([expect.objectContaining({ month: M, day: DAYS[0], sum: -ptsOf({ ...w.services[0]!, price: undefined }) })]);
    expect(next.due).toBe(0);
  });
  it("סכום שלילי מאושר כאפס, והיתרה עוברת הלאה", () => {
    const w = month();
    ok(w, "fin", approve(w));
    fix(w, DAYS[0]!, ["e1"]);
    // אין מפגשים בחודש הבא, ולכן כל מה שיש בו הוא החיוב
    w.services[0]!.status = "closed";
    w.services[0]!.stopped = NEXT;
    w.day = AFTER + 1;
    const owed = row(w, NEXT).adj[0]!.sum;
    ok(w, "fin", approve(w, NEXT));
    expect(w.ops.pay[`${NEXT}|מפעיל א`]!.sum).toBe(0);
    expect(row(w, AFTER).adj).toEqual([expect.objectContaining({ month: NEXT, sum: owed })]);
  });
  it("סדרת תיקונים ואישורים: מה ששולם ומה שפתוח שווה לנוכחות המתוקנת", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const w = month();
    ok(w, "fin", approve(w));
    for (let i = 0; i < 40; i++) {
      const d = DAYS[rnd(DAYS.length)]!;
      const came = [["e1", "e4"], ["e1"], ["e4"], []][rnd(4)]!;
      const r = w.ops.ses![`s1|${d}`]!;
      if (r.came.join() === came.join() && r.n === came.length) continue;
      fix(w, d, came);
    }
    const attended = DAYS.reduce((a, d) => a + w.ops.ses![`s1|${d}`]!.came.length, 0) * ptsOf(w.services[0]!);
    const paid = w.ops.pay[`${M}|מפעיל א`]!.sum;
    const open = (w.ops.adj ?? []).filter((x) => x.used === undefined).reduce((a, x) => a + x.sum, 0);
    expect(paid + open).toBe(attended);
  });
  it("מפעיל שיש לו רק זיכוי עדיין מופיע", () => {
    const w = month();
    ok(w, "fin", approve(w));
    fix(w, DAYS[0]!, ["e1"]);
    w.services[0]!.status = "closed";
    w.services[0]!.stopped = NEXT;
    expect(row(w, NEXT)).toMatchObject({ sum: 0, due: 0 });
    expect(row(w, NEXT).adj).toHaveLength(1);
  });
});

describe("הסכם", () => {
  const prov = (w: World) => w.ops.prov.find((p) => p.name === "מפעיל א")!;
  const sign = (w: World, day: number, until: number | null) => {
    const today = w.day;
    w.day = day;
    ok(w, "hq", { t: "provdoc", id: prov(w).id, doc: "agreement", until });
    w.day = today;
  };
  it("מפגש אחרי שההסכם פג לא נכנס לסכום, ומוצג בנפרד", () => {
    const w = month();
    const full = row(w).due;
    prov(w).docs.agreement = DAYS[1]!;
    const r = row(w);
    expect(r.due).toBeLessThan(full);
    expect(r.due + r.excluded).toBe(full);
    expect(r.outside.map((x) => x.day)).toEqual(DAYS.slice(2));
    no(w, "fin", approve(w, M, { sum: full }), /הסכום השתנה/);
    ok(w, "fin", approve(w));
    expect(w.ops.pay[`${M}|מפעיל א`]).toMatchObject({ sum: r.due, excluded: r.excluded });
  });
  it("חידוש אחרי שפג לא מכשיר בדיעבד", () => {
    const w = month();
    prov(w).docs.agreement = DAYS[1]!;
    const before = row(w).due;
    sign(w, NEXT + 1, NEXT + 300);
    expect(row(w).due).toBe(before);
    expect(row(w).noDocs).toBe(false);
  });
  it("חידוש בזמן: אין חור", () => {
    const w = month();
    prov(w).docs.agreement = DAYS[1]!;
    sign(w, DAYS[1]!, NEXT + 300);
    expect(row(w).excluded).toBe(0);
  });
  it("בלי הסכם בכלל אין אישור", () => {
    const w = month();
    delete prov(w).docs.agreement;
    no(w, "fin", approve(w, M, { sum: 0 }), /ההסכם לא בתוקף/);
  });
});

describe("מי רואה", () => {
  it("המפעיל את הזיכויים שלו, רכזת לא רואה כסף של חשבונות", () => {
    const w = month();
    ok(w, "fin", approve(w));
    fix(w, DAYS[0]!, ["e1"]);
    expect(view(w, { id: "v", name: "", role: "provider", prov: "מפעיל א" }).ops.adj).toHaveLength(1);
    expect(view(w, { id: "v2", name: "", role: "provider", prov: "מפעיל ב" }).ops.adj).toEqual([]);
    expect(view(w, { id: "c", name: "", role: "ops", nbs: ["n1"] }).ops.adj ?? []).toEqual([]);
    expect(view(w, { id: "f", name: "", role: "ops", fin: true }).ops.adj).toHaveLength(1);
  });
});
