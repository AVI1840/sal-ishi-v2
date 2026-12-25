// אימות מדגמי: המערכת בוחרת הגעות ושואלת. אי התאמה מעכבת את המפגש, עולה לרכזת, והכסף לא אובד ולא משולם פעמיים.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { payments, jobs, provPay } from "../src/ops";
import { budget } from "../src/budget";
import { REPORTS } from "../src/reports";
import { pending, sampled, vKey, VERIFY } from "../src/verify";
import type { World } from "../src/types";
import { monthStart } from "../src/util";
import { enr, mk, run, USERS, type Uid } from "./fixture";

const DAY = 70;
const MONTH = monthStart(monthStart(DAY) - 1);
/** 40 אנשים בקבוצה אחת, שלושה מפגשים בחודש שעבר, כולם דווחו כמגיעים */
function world(): { w: World; days: number[] } {
  const w = mk();
  const base = w.people[1]!;
  w.people = Array.from({ length: 40 }, (_, i) => ({ ...base, id: `q${i}`, ext: `x-${i}`, comp: "c1", enr: [enr(`m${i}`, "s1", { start: MONTH })], led: [] }));
  w.services[0]!.taken = 40;
  w.services = [w.services[0]!];
  w.ops.asks = [];
  w.ops.prov[0]!.terms = [[0, 999]];
  const days: number[] = [];
  for (let d = MONTH; d < monthStart(DAY) && days.length < 3; d++) if (w.services[0]!.days.includes((((d + 2) % 7) + 7) % 7)) days.push(d);
  for (const day of days) expect(run(w, "coord", { t: "report", svc: "s1", day, n: 40, came: w.people.map((p) => p.enr[0]!.id), guests: 0, why: "בדיקה" }).r.ok).toBe(true);
  return { w, days };
}
/** מפגשים שלא דווחו היו חוסמים את האישור, ולכן מדווחים גם אותם */
function full() {
  const { w } = world();
  for (let d = MONTH; d < monthStart(DAY); d++) run(w, "coord", { t: "report", svc: "s1", day: d, n: 40, came: w.people.map((p) => p.enr[0]!.id), guests: 0, why: "בדיקה" });
  return w;
}
const who = (w: World, eid: string) => w.people.find((p) => p.enr.some((e) => e.id === eid))!.id;
const chosen = (w: World) => Object.values(w.ops.ses!).flatMap((r) => r.came.filter((eid) => sampled(w, r.svc, r.day, eid)).map((eid) => ({ pid: who(w, eid), svc: r.svc, day: r.day, eid })));
type X = ReturnType<typeof chosen>[number];
const row = (w: World) => payments(w, MONTH).find((r) => r.prov === "מפעיל א")!;
const ask = (w: World, u: Uid, x: X, came: boolean) => run(w, u, { t: "verify", ...x, came });
const set = (w: World, u: Uid, x: X, res: "stands" | "removed") => run(w, u, { t: "verifyset", ...x, res, why: "נבדק מול המפעיל" });
const approve = (w: World, u: Uid = "fin") => run(w, u, { t: "approve", month: MONTH, prov: "מפעיל א", sum: row(w).due });

describe("בחירת המדגם", () => {
  it("כחמישה אחוזים, ואצל מפעיל חדש כעשרים, ותמיד אותה בחירה", () => {
    const w = mk();
    const n = (opened: number) => {
      w.services[0]!.opened = opened;
      for (const s of w.services) s.opened = opened;
      let k = 0;
      for (let i = 0; i < 4000; i++) if (sampled(w, "s1", DAY, `e${i}`)) k++;
      return k / 40;
    };
    expect(n(DAY - 200)).toBeGreaterThan(VERIFY.rate - 1.5);
    expect(n(DAY - 200)).toBeLessThan(VERIFY.rate + 1.5);
    expect(n(DAY - 10)).toBeGreaterThan(VERIFY.newRate - 3);
    expect(n(DAY - 10)).toBeLessThan(VERIFY.newRate + 3);
    expect(n(DAY - 10)).toBe(n(DAY - 10));
  });
  it("המלווה רואה לאימות רק את האנשים שלה, מהשבועיים האחרונים, ואותה בחירה כמו בשרת", () => {
    const w = mk();
    for (const s of w.services) s.opened = DAY - 10;
    w.people = w.people.slice(0, 1);
    w.people[0]!.enr = Array.from({ length: 60 }, (_, i) => enr(`z${i}`, "s1", { att: [[DAY - 40, "came"], [DAY - 3, "came"]] }));
    const all = pending(w, "c1");
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((x) => x.day === DAY - 3)).toBe(true);
    expect(pending(view(w, USERS.comp), "c1").map((x) => x.eid)).toEqual(all.map((x) => x.eid));
    expect(pending(w, "c2")).toEqual([]);
  });
});

describe("תשובה ואי התאמה", () => {
  it("רק מי שמלווה את האדם או הרכזת, ורק על מה שנבחר, ופעם אחת", () => {
    const w = full();
    const x = chosen(w)[0]!;
    const other = Object.values(w.ops.ses!)[0]!.came.find((eid) => !sampled(w, "s1", Object.values(w.ops.ses!)[0]!.day, eid))!;
    for (const u of ["vendor", "fin", "citizen", "state"] as const) expect(ask(w, u, x, true).r.ok, u).toBe(false);
    expect(ask(w, "comp", { ...x, day: Object.values(w.ops.ses!)[0]!.day, eid: other, pid: who(w, other) }, false).r.ok).toBe(false);
    expect(ask(w, "comp", x, true).r.ok).toBe(true);
    expect(ask(w, "comp", x, false).r.ok).toBe(false);
  });
  it("אי התאמה מעכבת את המפגש בלבד, ועולה לרכזת. שאר החשבון מאושר", () => {
    const w = full();
    const before = row(w).due;
    const x = chosen(w)[0]!;
    expect(ask(w, "comp", x, false).r.ok).toBe(true);
    const r = row(w);
    expect(r.held).toEqual([{ svc: "s1", day: x.day, sum: expect.any(Number) }]);
    expect(r.due + r.held[0]!.sum).toBe(before);
    expect(jobs(w, "n1").filter((j) => j.kind === "verify")).toHaveLength(1);
    expect(approve(w).r.ok).toBe(true);
    expect(row(w).due).toBe(r.due);
    expect(row(w).held).toEqual(r.held);
  });
  it.each(["stands", "removed"] as const)("הכרעה אחרי אישור (%s): הסכום על המפגש עובר לחשבון הבא, בדיוק פעם אחת", (res) => {
    const w = full();
    const whole = row(w).due;
    const x = chosen(w)[0]!;
    ask(w, "comp", x, false);
    const sum = row(w).held[0]!.sum;
    approve(w);
    const paid = row(w).due;
    const y = set(w, "coord", x, res);
    expect(y.r.ok).toBe(true);
    const adj = (w.ops.adj ?? []).filter((a) => a.used === undefined);
    const one = res === "stands" ? sum : sum - sum / 40;
    expect(adj.reduce((a, b) => a + b.sum, 0)).toBe(one);
    expect(paid + one).toBe(res === "stands" ? whole : whole - sum / 40);
    expect(set(w, "coord", x, res).r.ok).toBe(false);
  });
  it("הכרעה לפני אישור: המפגש חוזר לחשבון, בלי מי שלא הגיע", () => {
    const w = full();
    const whole = row(w).due;
    const x = chosen(w)[0]!;
    ask(w, "comp", x, false);
    const sum = row(w).held[0]!.sum;
    set(w, "coord", x, "removed");
    expect(row(w).held).toEqual([]);
    expect(row(w).due).toBe(whole - sum / 40);
    expect(w.ops.adj ?? []).toEqual([]);
  });
  it("תיקון נוכחות רגיל על מפגש מעוכב לא יוצר זיכוי כפול", () => {
    const w = full();
    const x = chosen(w)[0]!;
    ask(w, "comp", x, false);
    approve(w);
    const rec = w.ops.ses![`s1|${x.day}`]!;
    run(w, "coord", { t: "fix", svc: "s1", day: x.day, rev: rec.rev, n: 39, came: rec.came.filter((e) => e !== x.eid), guests: 0, why: "טעות" });
    expect((w.ops.adj ?? []).filter((a) => a.used === undefined)).toEqual([]);
  });
  it("מי שהכריע לא מאשר את אותו חשבון, ומי שדיווח על המפגש לא מאמת אותו", () => {
    const w = full();
    const x = chosen(w)[0]!;
    expect(ask(w, "coord", x, true).r.ok).toBe(false);
    ask(w, "comp", x, false);
    set(w, "hq", x, "stands");
    expect(approve(w, "hq").r).toMatchObject({ ok: false });
  });
  it("המפעיל רואה שמפגש מעוכב, בלי לדעת מי אמר", () => {
    const w = full();
    const x = chosen(w)[0]!;
    ask(w, "comp", x, false);
    const p = provPay(view(w, USERS.vendor), "מפעיל א", MONTH);
    expect(p.held).toHaveLength(1);
    expect(JSON.stringify(view(w, USERS.vendor))).not.toContain(vKey(x.svc, x.day, x.eid));
  });
});

describe("תקציב וקובץ לכספים", () => {
  it("תקציב מול ביצוע: תקרה לפי מספר המשתתפים, וביצוע מהחשבון", () => {
    const w = full();
    const b = budget(w, MONTH);
    expect(b.people).toBe(40);
    expect(b.services.plan).toBe(40 * 500);
    expect(b.services.actual).toBe(row(w).due);
  });
  it("מי שהצטרף באמצע החודש נספר בנפרד, כי התקרה שלו מלאה והשימוש חלקי", () => {
    const w = full();
    expect(budget(w, MONTH).joined).toBe(0);
    w.people[0]!.joined = MONTH;
    w.people[1]!.joined = MONTH + 9;
    w.people[2]!.joined = MONTH - 1;
    expect(budget(w, MONTH).joined).toBe(2);
    expect(budget(w, MONTH).people).toBe(40);
  });
  it("קובץ הכספים מסתכם לחשבון שאושר, והמעוכב מופיע בנפרד", () => {
    const w = full();
    const x = chosen(w)[0]!;
    ask(w, "comp", x, false);
    approve(w);
    const [head, ...rows] = REPORTS.find((r) => r.id === "finance")!.rows(w, { month: MONTH, anon: String });
    const col = (n: string) => head!.indexOf(n);
    const of = (kind: string) => rows.filter((r) => r[col("סוג שורה")] === kind).reduce((a, r) => a + Number(r[col("סכום בשקלים")]), 0);
    expect(of("חשבון")).toBe(row(w).due);
    expect(of("מעוכב באימות")).toBe(row(w).held[0]!.sum);
  });
});
