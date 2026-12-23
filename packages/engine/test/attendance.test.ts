// נוכחות: מדווחים כמה אנשים בחדר ואז מסמנים שמות, ותיקון מתקן גם את הכסף.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { gaps, jobs, payments } from "../src/ops";
import type { Action, World } from "../src/types";
import { monthStart } from "../src/util";
import { DAY, enr, mk, run, USERS, type Uid } from "./fixture";

const report = (came: string[], x: Partial<Extract<Action, { t: "report" }>> = {}): Action => ({ t: "report", svc: "s1", day: DAY, n: came.length + (x.guests ?? 0), came, guests: 0, ...x });
const fix = (came: string[], rev: number, x: Partial<Extract<Action, { t: "fix" }>> = {}): Action => ({ t: "fix", svc: "s1", day: DAY, rev, n: came.length, came, guests: 0, why: "טעות בסימון", ...x });
const ok = (w: World, u: Uid, a: Action) => { const x = run(w, u, a); expect(x.r.ok ? "" : x.r.say, a.t).toBe(""); return x.r.say; };
const no = (w: World, u: Uid, a: Action, say: RegExp) => {
  const before = JSON.stringify(w);
  const { r, entries } = run(w, u, a);
  expect(r.ok, a.t).toBe(false);
  expect(r.say).toMatch(say);
  expect(entries).toHaveLength(0);
  expect(JSON.stringify(w)).toBe(before);
};
const person = (w: World, id: string) => w.people.find((p) => p.id === id)!;
const att = (w: World, pid: string, day = DAY) => person(w, pid).enr[0]!.att.filter((x) => x[0] === day).map((x) => x[1]);
const spent = (w: World, day = DAY) => w.people.flatMap((p) => p.led).filter((l) => l[0] === day).reduce((a, l) => a + l[1], 0);
const rec = (w: World, svc = "s1", day = DAY) => w.ops.ses?.[`${svc}|${day}`];

describe("דיווח", () => {
  it("מספר בחדר ושמות: מי שסומן מחויב, מי שלא רשום כלא הגיע, ונשמר מי דיווח", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"]));
    expect([att(w, "p1"), att(w, "p2")]).toEqual([["came"], ["missed"]]);
    expect(spent(w)).toBeGreaterThan(0);
    expect(rec(w)).toMatchObject({ n: 1, came: ["e1"], guests: 0, rev: 1, by: "vendor", at: DAY });
    expect(gaps(w, DAY, DAY + 1).filter((g) => g.s.id === "s1")).toHaveLength(0);
  });
  it("התשובה אומרת כמה הגיעו", () => {
    const { r } = run(mk(), "vendor", report(["e1", "e4"]));
    expect(r.say).toBe("נשמר, 2 הגיעו");
  });
  it("אורח נספר בחדר ולא מחויב", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"], { guests: 2 }));
    expect(rec(w)).toMatchObject({ n: 3, guests: 2 });
    const one = mk();
    ok(one, "vendor", report(["e1"]));
    expect(spent(w)).toBe(spent(one));
  });
  it("יותר שמות מאנשים בחדר, או פחות, לא נשלח", () => {
    no(mk(), "vendor", report(["e1", "e4"], { n: 1 }), /בחדר 1.*סומנו 2/);
    no(mk(), "vendor", report(["e1"], { n: 2 }), /בחדר 2.*סומנו 1/);
    no(mk(), "vendor", report(["e1", "e1"]), /פעמיים/);
  });
  it("אי אפשר לדווח על מי שלא רשום, מאושפז או עזב לפני המפגש", () => {
    no(mk(), "vendor", report(["e2"]), /לא רשום/);
    const w = mk();
    ok(w, "comp", { t: "hospital", pid: "p1", on: true });
    no(w, "vendor", report(["e1"]), /לפי המלווה/);
    const y = mk();
    Object.assign(person(y, "p2").enr[0]!, { status: "ended", end: DAY - 3 });
    no(y, "vendor", report(["e4"]), /לא רשום/);
  });
  it("מי שעזב אחרי המפגש עדיין נספר", () => {
    const w = mk();
    w.day = DAY + 1;
    Object.assign(person(w, "p2").enr[0]!, { status: "ended", end: DAY + 1 });
    ok(w, "vendor", report(["e4"]));
    expect(att(w, "p2")).toEqual(["came"]);
  });
  it("מי שחזר הביתה לא מדווח בדיעבד על ימי האשפוז", () => {
    const w = mk();
    w.day = DAY - 1;
    ok(w, "comp", { t: "hospital", pid: "p1", on: true });
    w.day = DAY + 1;
    ok(w, "comp", { t: "hospital", pid: "p1", on: false });
    no(w, "vendor", report(["e1"]), /לפי המלווה/);
    w.day = DAY + 7;
    ok(w, "vendor", report(["e1"], { day: DAY + 7 }));
  });
  it("אותו מפגש פעמיים, משני מכשירים, נרשם פעם אחת", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"]));
    no(w, "vendor", report(["e1", "e4"]), /כבר דווח/);
  });
  it("אותו אדם לא מגיע לשני מפגשים חופפים", () => {
    const w = mk();
    person(w, "p1").enr.push(enr("e9", "s6"));
    ok(w, "vendor2", report(["e9"], { svc: "s6" }));
    no(w, "vendor", report(["e1"]), /אדם p1.*קבוצה אחרת/);
  });
  it("רק מפגש שקיים בלוח: לא יום אחר, לא מחר, לא מפגש שבוטל", () => {
    no(mk(), "vendor", report(["e1"], { day: DAY - 1 }), /אין מפגש/);
    no(mk(), "vendor", report(["e1"], { day: DAY + 7 }), /./);
    const w = mk();
    w.services.find((s) => s.id === "s1")!.off = [DAY];
    no(w, "vendor", report(["e1"]), /אין מפגש/);
  });
  it("אחרי יומיים המפעיל שולח בקשה, והרכזת יכולה לרשום עם סיבה", () => {
    no(mk(), "vendor", report(["e1"], { day: DAY - 7 }), /בקשת תיקון/);
    no(mk(), "coord", report(["e1"], { day: DAY - 14 }), /למה/);
    ok(mk(), "coord", report(["e1"], { day: DAY - 14, why: "המפעיל התקשר" }));
    no(mk(), "other", report(["e1"], { why: "x" }), /./);
    no(mk(), "vendor2", report(["e1"]), /./);
    no(mk(), "fin", report(["e1"], { why: "x" }), /./);
    no(mk(), "hq", report(["e1"]), /למה/);
  });
});

describe("תיקון", () => {
  /** עוד 18 אנשים בקבוצה, סך הכול 20 */
  const big = () => {
    const w = mk();
    for (let i = 0; i < 18; i++) w.people.push({ ...structuredClone(person(w, "p3")), id: `q${i}`, enr: [enr(`g${i}`, "s1")] });
    return w;
  };
  const all = ["e1", "e4", ...Array.from({ length: 18 }, (_, i) => `g${i}`)];
  const sum = (w: World) => payments(w, monthStart(DAY)).find((r) => r.prov === "מפעיל א")!.sum;
  it("דיווח שגוי ואחריו תיקון מחזירים את התשלום לסכום הנכון, וההיסטוריה מראה את שניהם", () => {
    const right = big();
    ok(right, "vendor", report(all.slice(0, 14)));
    const w = big();
    w.day = DAY + 1;
    ok(w, "vendor", report(all));
    const wrong = sum(w);
    // תשלום מחושב עד אתמול, ולכן מסתכלים מהיום שאחרי המפגש
    const good = sum({ ...right, day: DAY + 1 });
    expect(wrong).toBeGreaterThan(good);
    ok(w, "coord", fix(all.slice(0, 14), 1));
    expect(sum(w)).toBe(good);
    expect(rec(w)!.log.map((l) => [l.rev, l.came])).toEqual([[1, 20], [2, 14]]);
    expect(rec(w)).toMatchObject({ by: "vendor", rev: 2, n: 14 });
    expect(att(w, "p1")).toEqual(["came"]);
    expect(w.people.find((p) => p.id === "q17")!.enr[0]!.att.filter((x) => x[0] === DAY)).toEqual([[DAY, "missed"]]);
  });
  it("תיקון הלוך ושוב לא צובר כסף", () => {
    const w = mk();
    ok(w, "vendor", report(["e1", "e4"]));
    const full = spent(w);
    ok(w, "vendor", fix([], 1));
    expect(spent(w)).toBe(0);
    ok(w, "vendor", fix(["e1", "e4"], 2));
    expect(spent(w)).toBe(full);
  });
  it("תיקון על סמך נתון ישן, בלי שינוי או בלי סיבה נדחה", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"]));
    no(w, "vendor", fix(["e4"], 0), /בינתיים/);
    no(w, "vendor", fix(["e1"], 1), /אין שינוי/);
    no(w, "vendor", fix(["e4"], 1, { why: "  " }), /./);
    no(mk(), "vendor", fix(["e1"], 0), /עוד לא דווח/);
  });
  it("המפעיל מתקן רק ביום המפגש", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"]));
    w.day = DAY + 1;
    no(w, "vendor", fix(["e4"], 1), /בקשת תיקון/);
  });
  it("מפגש שנרשם לפני הגרסה הזאת אפשר לתקן, והחיוב מוחזר", () => {
    const w = mk();
    const p = person(w, "p1");
    p.led.push([DAY - 7, 20, "e1"]);
    ok(w, "coord", fix([], 0, { day: DAY - 7 }));
    expect(spent(w, DAY - 7)).toBe(0);
    expect(att(w, "p1", DAY - 7)).toEqual(["missed"]);
  });
});

describe("בקשת תיקון", () => {
  const ask = (came: string[], day = DAY): Action => ({ t: "fixask", svc: "s1", day, n: came.length, came, guests: 0, why: "שכחתי לסמן" });
  const next = () => { const w = mk(); ok(w, "vendor", report(["e1"])); w.day = DAY + 1; return w; };
  const open = (w: World) => w.ops.asks!.find((a) => a.day === DAY && a.st === "open")!;
  it("המפעיל מבקש, הרכזת מאשרת, והנוכחות והכסף מתעדכנים", () => {
    const w = next();
    const before = spent(w);
    ok(w, "vendor", ask(["e1", "e4"]));
    expect(att(w, "p2")).toEqual(["missed"]);
    ok(w, "coord", { t: "fixset", id: open(w).id, ok: true, why: "" });
    expect(att(w, "p2")).toEqual(["came"]);
    expect(spent(w)).toBeGreaterThan(before);
    expect(w.ops.asks!.find((a) => a.day === DAY)).toMatchObject({ st: "ok", doneBy: "coord" });
    expect(rec(w)!.log.at(-1)).toMatchObject({ why: "שכחתי לסמן", by: "vendor" });
  });
  it("דחייה מחייבת סיבה, והמפעיל רואה אותה", () => {
    const w = next();
    ok(w, "vendor", ask(["e1", "e4"]));
    no(w, "coord", { t: "fixset", id: open(w).id, ok: false, why: " " }, /למה/);
    const id = open(w).id;
    ok(w, "coord", { t: "fixset", id, ok: false, why: "לא נמצא ברשימה" });
    expect(att(w, "p2")).toEqual(["missed"]);
    expect(view(w, USERS.vendor).ops.asks!.find((a) => a.id === id)).toMatchObject({ st: "no", answer: "לא נמצא ברשימה" });
  });
  it("בקשה אחת פתוחה לכל מפגש, ורק המפעיל של הקבוצה מבקש", () => {
    const w = next();
    ok(w, "vendor", ask(["e1", "e4"]));
    no(w, "vendor", ask(["e4"]), /כבר יש בקשה/);
    no(w, "vendor2", ask(["e4"]), /./);
    no(w, "vendor", { t: "fixset", id: open(w).id, ok: true, why: "" }, /./);
    no(w, "other", { t: "fixset", id: open(w).id, ok: true, why: "" }, /./);
  });
  it("אם הנוכחות השתנתה מאז הבקשה, אי אפשר לאשר אותה", () => {
    const w = next();
    ok(w, "vendor", ask(["e1", "e4"]));
    ok(w, "coord", fix(["e4"], 1));
    no(w, "coord", { t: "fixset", id: open(w).id, ok: true, why: "" }, /השתנו/);
  });
  it("מפגש שלא דווח בזמן: הבקשה היא הדיווח", () => {
    const w = mk();
    ok(w, "vendor", ask(["e1"], DAY - 21));
    ok(w, "coord", { t: "fixset", id: w.ops.asks!.at(-1)!.id, ok: true, why: "" });
    expect(rec(w, "s1", DAY - 21)).toMatchObject({ by: "vendor", came: ["e1"] });
  });
});

describe("מי רואה מה", () => {
  const w = mk();
  run(w, "vendor", report(["e1"]));
  run(w, "vendor2", report([], { svc: "s6" }));
  it("המפעיל רק את הקבוצות שלו, הרכזת רק את השכונה שלה", () => {
    expect(Object.keys(view(w, USERS.vendor).ops.ses ?? {})).toEqual([`s1|${DAY}`]);
    expect(Object.keys(view(w, USERS.coord).ops.ses ?? {})).toContain(`s1|${DAY}`);
    expect(Object.keys(view(w, USERS.coord).ops.asks ?? {})).not.toHaveLength(0);
    expect(Object.keys(view(w, USERS.other).ops.ses ?? {})).toEqual([]);
    expect(view(w, USERS.other).ops.asks ?? []).toEqual([]);
  });
  it("אזרח, מלווה, מדינה והגורם המקצועי לא מקבלים רשומות מפגש", () => {
    for (const u of ["citizen", "comp", "state", "prof"] as const) {
      const v = view(w, USERS[u]);
      expect([v.ops.ses, v.ops.asks], u).toEqual([undefined, undefined]);
    }
  });
});

describe("אין שתי קבוצות באותה שעה", () => {
  it("גם לא דרך סיכום השיחה של המלווה", () => {
    const w = mk();
    no(w, "comp", { t: "talk", pid: "p1", note: "", barriers: [], fixes: [{ k: "add", svc: "s6" }], consent: "voice" }, /באותה שעה/);
  });
});

describe("בקשת תיקון בתור של הרכזת", () => {
  it("מופיעה בעבודה להיום עם לפני, אחרי והסיבה, ונעלמת אחרי ההחלטה", () => {
    const w = mk();
    ok(w, "vendor", report(["e1"]));
    w.day = DAY + 1;
    ok(w, "vendor", { t: "fixask", svc: "s1", day: DAY, n: 2, came: ["e1", "e4"], guests: 0, why: "שכחתי לסמן" });
    const mine = () => jobs(view(w, USERS.coord)).filter((j) => j.kind === "fix");
    const job = mine().find((j) => j.ask === w.ops.asks!.at(-1)!.id)!;
    expect(job).toMatchObject({ when: 0, why: expect.stringMatching(/1 הגיעו.*2 הגיעו.*שכחתי לסמן/) });
    expect(jobs(view(w, USERS.other)).some((j) => j.kind === "fix")).toBe(false);
    ok(w, "coord", { t: "fixset", id: w.ops.asks!.at(-1)!.id, ok: true, why: "" });
    expect(mine().some((j) => j.why.includes("שכחתי לסמן"))).toBe(false);
  });
});
