// שינוי שעה, מקום, מחיר או מפעיל של קבוצה מתאריך. מה שהיה לפני התאריך לא משתנה.
import { describe, expect, it } from "vitest";
import { happened, rosterOn } from "../src/attendance";
import { sessions } from "../src/core";
import { keptNb } from "../src/metrics";
import { changePreview } from "../src/move";
import { gaps, payments } from "../src/ops";
import type { Action, World } from "../src/types";
import { fromIso, iso, monthStart } from "../src/util";
import { step as nextDay } from "../src/world";
import { DAY, enr, mk, run, USERS, type Uid } from "./fixture";

const FROM = DAY + 7;
const move = (x: Partial<Extract<Action, { t: "svcmove" }>> = {}): Action => ({ t: "svcmove", id: "s1", from: FROM, hour: "11:00", place: "מתנ״ס", provider: "מפעיל א", ...x });
const to = (w: World, day: number) => { while (w.day < day) nextDay(w); };
const svc = (w: World, id: string) => w.services.find((s) => s.id === id)!;
const next = (w: World) => svc(w, svc(w, "s1").next!);
const ok = (w: World, u: Uid, a: Action) => { const x = run(w, u, a); expect(x.r.ok, x.r.say).toBe(true); return x; };
const no = (w: World, u: Uid, a: Action, say: RegExp) => {
  const before = JSON.stringify(w);
  const x = run(w, u, a);
  expect(x.r.ok, x.r.say).toBe(false);
  expect(x.r.say).toMatch(say);
  expect([x.entries.length, JSON.stringify(w)]).toEqual([0, before]);
};
const roster = (w: World, sid: string, d: number) => rosterOn(w, sid, d).map((m) => m.p.id).sort();

describe("שינוי קבוצה מתאריך", () => {
  it("עד התאריך הקבוצה הישנה ממשיכה כרגיל, ומהתאריך היא מוחלפת", () => {
    const w = mk();
    ok(w, "coord", move());
    expect([svc(w, "s1").hour, next(w).hour, next(w).opened]).toEqual(["09:00", "11:00", FROM]);
    expect(sessions(svc(w, "s1"), DAY, DAY + 21)).toEqual([DAY]);
    expect(sessions(next(w), DAY, DAY + 21)).toEqual([FROM, FROM + 7]);
    expect(roster(w, "s1", DAY)).toEqual(["p1", "p2"]);
  });

  it("תאריך משדה הקלט חוזר לאותו יום", () => expect(fromIso(iso(DAY))).toBe(DAY));

  it("בתאריך עצמו הנרשמים עוברים, עם אותה הרשמה", () => {
    const w = mk();
    ok(w, "coord", move());
    to(w, FROM);
    expect([svc(w, "s1").status, svc(w, "s1").taken, next(w).taken]).toEqual(["closed", 0, 2]);
    expect(roster(w, next(w).id, FROM)).toEqual(["p1", "p2"]);
    expect(roster(w, "s1", DAY)).toEqual(["p1", "p2"]);
    expect(happened(svc(w, "s1"), DAY)).toBe(true);
    expect(happened(svc(w, "s1"), FROM)).toBe(false);
  });

  it("מי שמחכה או קיבל הצעה עובר לקבוצה החדשה", () => {
    const w = mk();
    w.people[2]!.enr.push(enr("e9", "s1", { status: "wait", start: DAY - 3 }));
    ok(w, "coord", move({ from: DAY }));
    expect(w.people[2]!.enr.find((e) => e.id === "e9")).toMatchObject({ status: "wait", svc: svc(w, "s1").next });
  });

  it("שינוי מהיום חל מיד", () => {
    const w = mk();
    ok(w, "coord", move({ from: DAY }));
    expect(svc(w, "s1").status).toBe("closed");
    expect(roster(w, next(w).id, DAY)).toEqual(["p1", "p2"]);
    expect(roster(w, "s1", DAY)).toEqual([]);
  });

  it("מחיר חדש לא משנה תשלום על מה שכבר היה", () => {
    const w = mk();
    ok(w, "vendor", { t: "report", svc: "s1", day: DAY, n: 1, came: ["e1"], guests: 0 });
    // מפגש נכנס לחשבון אחרי שהיום נגמר
    nextDay(w);
    const was = payments(w, monthStart(DAY)).find((x) => x.prov === "מפעיל א")!.due;
    expect(was).toBeGreaterThan(0);
    ok(w, "coord", move({ price: 90 }));
    expect(payments(w, monthStart(DAY)).find((x) => x.prov === "מפעיל א")!.due).toBe(was);
    expect([svc(w, "s1").price, next(w).price]).toEqual([undefined, 90]);
  });

  it("מפעיל שהוחלף עדיין מדווח על המפגש הישן, והחסר לא נעלם", () => {
    const w = mk();
    ok(w, "coord", move({ provider: "מפעיל ב" }));
    to(w, FROM);
    expect(gaps(w, DAY - 1, FROM + 1).some((g) => g.s.id === "s1" && g.day === DAY)).toBe(true);
    ok(w, "coord", { t: "report", svc: "s1", day: DAY, n: 1, came: ["e1"], guests: 0, why: "נשכח" });
    expect(payments(w, monthStart(DAY)).some((x) => x.prov === "מפעיל ב")).toBe(false);
    expect(payments(w, monthStart(DAY)).find((x) => x.prov === "מפעיל א")!.due).toBeGreaterThan(0);
  });

  it("כל נרשם מקבל רישום בתיק", () => {
    const w = mk();
    ok(w, "coord", move());
    expect(w.log.filter((l) => l.pid && /משתנה/.test(l.text)).map((l) => l.pid).sort()).toEqual(["p1", "p2"]);
  });

  it("המעבר לא נספר כנשירה", () => {
    const w = mk();
    const was = keptNb(w, "club", "n1");
    ok(w, "coord", move({ from: DAY }));
    expect(keptNb(w, "club", "n1")).toEqual(was);
  });

  it("לפני האישור רואים כמה נרשמים, ולמי יש פעילות אחרת בשעה החדשה", () => {
    const w = mk();
    w.people[0]!.enr.push(enr("e8", "s6"));
    svc(w, "s6").hour = "11:00";
    const x = changePreview(w, "s1", "11:00");
    expect([x.enrolled, x.clash.map((p) => p.id)]).toEqual([2, ["p1"]]);
  });

  it.each<[string, Action, RegExp, Uid?]>([
    ["תאריך שעבר", move({ from: DAY - 1 }), /תאריך שעבר/],
    ["תאריך רחוק מדי", move({ from: DAY + 400 }), /רחוק/],
    ["בלי שינוי", move({ hour: "09:00" }), /אין שינוי/],
    ["שעה לא תקינה", move({ hour: "99:99" }), /השעה/],
    ["מפעיל בלי מסמכים", move({ provider: "מפעיל ג" }), /מסמכים/],
    ["מפעיל שלא קיים", move({ provider: "אין" }), /לא נמצא/],
    ["קבוצה בלי שעה", move({ id: "s4" }), /בלי שעה|מוצר/],
    ["רכזת של שכונה אחרת", move(), /לא מותרת/, "other"],
    ["מפעיל", move(), /לא מותרת/, "vendor"],
  ])("נדחה: %s", (_, a, say, u = "coord") => no(mk(), u, a, say));

  it("נדחה: המפגש של היום כבר דווח", () => {
    const w = mk();
    ok(w, "vendor", { t: "report", svc: "s1", day: DAY, n: 1, came: ["e1"], guests: 0 });
    no(w, "coord", move({ from: DAY }), /כבר דווח/);
  });

  it("נדחה: כבר קבוע שינוי לקבוצה", () => {
    const w = mk();
    ok(w, "coord", move());
    no(w, "coord", move({ hour: "12:00" }), /כבר קבוע שינוי/);
    no(w, "coord", { t: "svcset", id: "s1", status: "closed" }, /כבר קבוע שינוי/);
  });
});
