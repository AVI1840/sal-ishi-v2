import { beforeAll, describe, expect, it } from "vitest";
import { may, view, type User } from "../src/engine/access";
import { assignRoute, backAt, careAt, logged, minutes, regress, routeRows, spans, stageDue, stageOf, stageRows, suggestStage, trendOf } from "../src/engine/care";
import { util30 } from "../src/engine/core";
import { routes, stages } from "../src/engine/kpi";
import { reqs } from "../src/engine/policy";
import { csv, REPORTS } from "../src/engine/reports";
import { apply, create, HAIM, RONIT } from "../src/engine/sim";
import { flag } from "../src/engine/triage";
import type { Action, Person, StageN, World } from "../src/engine/types";

// ערכים לבדיקה בלבד. הם לא הערכים שנקבעו או הוצעו לתוכנית
const P = { stepShare: 0.4, stageEvery: 70, backUse: 0.3, reviewAfter: 60 };
let base = "", plain = "";
const fresh = (): World => JSON.parse(base) as World;
beforeAll(() => { base = JSON.stringify(create(P)); plain = JSON.stringify(create()); }, 30000);
const act = (w: World, a: Action) => apply(w, a);
/** אדם רגוע בלי היסטוריה, שאפשר לבנות לו כל מצב */
const calm = (w: World): Person => {
  const p = w.people.find((x) => x.nb === "pz" && x.id !== HAIM && x.joined < -80 && x.level < 3 && !x.track && !flag(w, x) && !reqs(w).some((r) => r.pid === x.id))!;
  Object.assign(p, { care: undefined, stages: undefined, work: undefined, route: undefined, calls: [], barriers: [], handled: undefined });
  return p;
};
/** הגעות קבועות: n בשבוע, מהיום from ועד to */
const attend = (w: World, p: Person, from: number, to: number, n = 1) => {
  const s = w.services.filter((x) => x.nb === "pz" && !x.status && ["club", "walk", "games"].includes(x.tpl)).slice(0, n);
  p.enr = s.map((x, i) => ({ id: `e-t${i}`, svc: x.id, start: from, status: "active", by: "citizen", att: Array.from({ length: Math.ceil((to - from) / 7) }, (_, k): [number, "came"] => [from + k * 7, "came"]) }));
  p.led = p.enr.flatMap((e) => e.att.map((a): [number, number, string] => [a[0], 60, e.id])).sort((a, b) => a[0] - b[0]);
};

describe("היסטוריית ליווי", () => {
  it("כל שינוי נשמר עם תאריך, סיבה ומי החליט, ולא דורס את הקודם", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = -200;
    act(w, { t: "track", pid: p.id, k: "light", why: "שגרה יציבה" });
    w.day = 40;
    act(w, { t: "track", pid: p.id, k: "full", why: "השימוש ירד" });
    expect(p.care!.map((c) => [c.day, c.k, c.why])).toEqual([[0, "light", "שגרה יציבה"], [40, "full", "השימוש ירד"]]);
    expect(p.care!.every((c) => c.by === w.comps.find((x) => x.id === p.comp)!.name)).toBe(true);
    w.day = 50;
    expect(spans(w, p)).toEqual([{ k: "full", from: -200, to: 0 }, { k: "light", from: 0, to: 40 }, { k: "full", from: 40, to: 50 }]);
    expect([careAt(p, -1), careAt(p, 0), careAt(p, 39), careAt(p, 40)]).toEqual(["full", "light", "light", "full"]);
  });
  it("כולם מתחילים בליווי מלא, ואי אפשר לקצר את התקופה", () => {
    const w = fresh();
    expect(w.people.filter((p) => p.care?.length).every((p) => spans(w, p)[0]!.k === "full" && spans(w, p)[0]!.to - p.joined >= w.rules.policy.lightAfter)).toBe(true);
    const p = calm(w);
    p.joined = -w.rules.policy.lightAfter + 1;
    act(w, { t: "track", pid: p.id, k: "light", why: "x" });
    expect([p.track, p.care]).toEqual([undefined, undefined]);
  });
  it("גם אישור של רכז וגם סוף השהיה נרשמים בהיסטוריה", () => {
    const w = fresh();
    const p = calm(w);
    act(w, { t: "review", pid: p.id, res: "pause", why: "נסיעה" });
    act(w, { t: "reqset", id: reqs(w).find((r) => r.pid === p.id)!.id, ok: true });
    expect(p.care).toEqual([{ day: 0, k: "pause", why: "נסיעה", by: "רכז השכונה" }]);
    act(w, { t: "tick", days: 91 });
    expect(p.track).toBeUndefined();
    expect(p.care!.at(-1)).toMatchObject({ day: 90, k: "full", by: "מערכת" });
  }, 30000);
  it("החלטה להישאר נרשמת, ולא פותחת תקופה חדשה", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = -200;
    act(w, { t: "track", pid: p.id, k: "full", why: "עוד צריך קשר שוטף" });
    expect(p.care!.length).toBe(1);
    expect(spans(w, p).length).toBe(1);
  });
});

describe("חזרה לליווי מלא", () => {
  const light = (w: World) => { const p = calm(w); Object.assign(p, { joined: -300, track: { k: "light", from: -100 }, care: [{ day: -100, k: "light", why: "x", by: "x" }], lastContact: -20, handled: -20, meas: [{ day: -297, by: "x", a: [1, 1, 1, 1, 1, 1] }, { day: -200, by: "x", a: [1, 1, 1, 1, 1, 1] }], stages: [{ day: -10, n: 3, sug: 3, by: "x" }] }); return p; };
  it("ירידה בשימוש בליווי מצומצם מחזירה את האדם לרשימת המלווה", () => {
    const w = fresh();
    const p = light(w);
    attend(w, p, -98, 0, 1);
    p.led = p.led.map((l) => [l[0], 20, l[2]]);
    expect(util30(w, p)).toBeLessThan(backAt(w));
    expect(flag(w, p)?.r).toBe("wake");
    act(w, { t: "track", pid: p.id, k: "full", why: "השימוש ירד" });
    expect(p.track).toBeUndefined();
    expect(flag(w, p)).toBeNull();
  });
  it("מי שממשיך להשתתף נשאר בליווי מצומצם בלי פנייה מיותרת", () => {
    const w = fresh();
    const p = light(w);
    attend(w, p, -98, 0, 2);
    expect(util30(w, p)).toBeGreaterThan(backAt(w));
    expect(flag(w, p)).toBeNull();
  });
  it("הסף הוא הגדרה. בלי סף נפרד משתמשים בדגל האדום", () => {
    const w = JSON.parse(plain) as World;
    expect(backAt(w)).toBe(w.rules.redFlag);
    w.rules.policy.backUse = 0.1;
    expect(backAt(w)).toBe(0.1);
  });
  it("המדידה החוזרת מגיעה גם למי שבליווי מצומצם, אחרת אין השוואה", () => {
    const w = fresh();
    const p = light(w);
    attend(w, p, -98, 0, 2);
    p.meas = [{ day: -110, by: "x", a: [1, 1, 1, 1, 1, 1] }];
    expect(flag(w, p)?.r).toBe("measure");
  });
});

describe("שלב ההתפתחות", () => {
  it("ההצעה: מכירים, מתנסים, קבועים, עצמאיים", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = -150;
    const n = (f: () => void) => { f(); return suggestStage(w, p).n; };
    expect([n(() => { p.enr = []; }), n(() => attend(w, p, -21, -7)), n(() => attend(w, p, -42, 1)), n(() => attend(w, p, -140, 1))]).toEqual([1, 2, 3, 4]);
    p.barriers = [{ id: "mood", since: -5 }];
    expect(suggestStage(w, p).n).toBe(3);
  });
  it("המערכת מציעה, והמלווה קובעת. ההצעה נשמרת לצד ההחלטה", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = -150;
    attend(w, p, -140, 1);
    act(w, { t: "stage", pid: p.id, n: 2, note: "עוד לא יוצאת לבד" });
    expect(stageOf(p)).toMatchObject({ n: 2, sug: 4, note: "עוד לא יוצאת לבד" });
    act(w, { t: "stage", pid: p.id, n: 3 });
    expect(p.stages!.length).toBe(1);
    w.day = 70;
    act(w, { t: "stage", pid: p.id, n: 4, lead: true });
    expect([p.stages!.length, trendOf(p), stageOf(p)!.lead]).toEqual([2, "up", true]);
    act(w, { t: "stage", pid: p.id, n: 5 as StageN });
    expect(p.stages!.length).toBe(2);
  });
  it("שינוי שלב לא משנה את רמת הליווי, ושינוי ליווי לא משנה שלב", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = -200;
    act(w, { t: "stage", pid: p.id, n: 4 });
    expect([p.track, p.care]).toEqual([undefined, undefined]);
    act(w, { t: "track", pid: p.id, k: "light", why: "x" });
    expect(p.stages!.length).toBe(1);
  });
  it("התרעה על נסיגה ועל תיק שלא עודכן, ורק אם נקבעה תדירות", () => {
    const w = fresh();
    const p = calm(w);
    Object.assign(p, { joined: -150, lastContact: -20, handled: -20, meas: [{ day: -147, by: "x", a: [1, 1, 1, 1, 1, 1] }, { day: -50, by: "x", a: [1, 1, 1, 1, 1, 1] }], stages: [{ day: -69, n: 4, sug: 4, by: "x" }] });
    attend(w, p, -140, 1, 3);
    expect([regress(w, p), flag(w, p)]).toEqual([false, null]);
    w.day = 1;
    expect([stageDue(w, p), flag(w, p)?.r]).toEqual([1, "stage"]);
    p.barriers = [{ id: "mood", since: -3 }];
    expect([regress(w, p), flag(w, p)?.r]).toEqual([true, "regress"]);
    p.barriers = [];
    w.rules.policy.stageEvery = null;
    expect([stageDue(w, p), flag(w, p)]).toEqual([null, null]);
  });
});

describe("מסלול הניסוי וזמן הליווי", () => {
  it("השיוך קבוע לכל אדם, קרוב לחלק שנקבע, ואין פעולה שמשנה אותו", () => {
    const w = fresh();
    const ps = w.people.filter((p) => p.route);
    expect(ps.length).toBeGreaterThan(900);
    expect(ps.filter((p) => p.route!.id === "step").length / ps.length).toBeCloseTo(0.4, 1);
    const p = ps[0]!;
    const was = p.route!.id;
    w.rules.policy.stepShare = was === "step" ? 0 : 1;
    assignRoute(w, p);
    expect(p.route!.id).toBe(was);
    const v = JSON.parse(plain) as World;
    assignRoute(v, v.people[0]!);
    expect(v.people.some((x) => x.route)).toBe(false);
  });
  it("אדם חדש משויך בשיחת ההיכרות", () => {
    const w = fresh();
    const p = calm(w);
    act(w, { t: "welcome", pid: p.id, goals: ["people"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "phone" });
    expect(p.route).toMatchObject({ day: 0 });
  });
  it("במסלול המדורג מועד המעבר עולה עד שמחליטים, ובמסלול המלא לא", () => {
    const w = fresh();
    const p = calm(w);
    Object.assign(p, { joined: -230, route: { id: "step", day: -230 }, lastContact: -1, handled: -1, stages: [{ day: -5, n: 3, sug: 3, by: "x" }], meas: [{ day: -227, by: "x", a: [1, 1, 1, 1, 1, 1] }, { day: -130, by: "x", a: [1, 1, 1, 1, 1, 1] }] });
    attend(w, p, -98, 1, 3);
    expect(flag(w, p)?.r).toBe("half");
    p.route!.id = "full";
    expect(flag(w, p)).toBeNull();
    p.route!.id = "step";
    act(w, { t: "track", pid: p.id, k: "full", why: "עוד לא" });
    expect(flag(w, p)).toBeNull();
    w.day = 89; p.handled = 88; p.lastContact = 88; attend(w, p, -98, 90, 3); p.stages![0]!.day = 80;
    expect(flag(w, p)?.r).not.toBe("half");
    w.day = 90;
    expect(flag(w, p)?.r).toBe("half");
  });
  it("דקות: לחיצה חוזרת מתקנת, סוגים שונים מצטברים, ומספר לא סביר נדחה", () => {
    const w = fresh();
    const p = calm(w);
    act(w, { t: "spent", pid: p.id, k: "call", min: 10 });
    act(w, { t: "spent", pid: p.id, k: "call", min: 20 });
    act(w, { t: "spent", pid: p.id, k: "visit", min: 45 });
    act(w, { t: "spent", pid: p.id, k: "call", min: -5 });
    act(w, { t: "spent", pid: p.id, k: "call", min: 9999 });
    expect([p.work, minutes(p, 0, 1), logged(p, 0, 1)]).toEqual([[[0, "call", 20], [0, "visit", 45]], 65, { days: 1, got: 1 }]);
  });
  it("תיאום נספר בזמן, אבל הוא לא קשר עם האדם", () => {
    const w = fresh();
    const p = calm(w);
    p.lastContact = -40;
    act(w, { t: "spent", pid: p.id, k: "coord", min: 10 });
    expect([p.lastContact, p.calls]).toEqual([-40, []]);
  });
  it("ההשוואה בין המסלולים מסתכמת מהרישומים, ומסתירה קבוצות קטנות", () => {
    const w = fresh();
    const r = routeRows(w).find((x) => x.id === "step")!;
    const ps = w.people.filter((p) => p.route?.id === "step" && p.joined <= -30 && p.track?.k !== "pause" && w.nbs.some((n) => n.id === p.nb && !n.setup));
    expect(r.n).toBe(ps.length);
    expect(r.min!).toBeCloseTo((ps.reduce((a, p) => a + minutes(p, -30, 1), 0) / ps.length / 31) * 30, 6);
    expect(r.cover!).toBeGreaterThan(0.5);
    w.people = w.people.filter((p) => p.route?.id !== "step").concat(ps.slice(0, 3));
    expect(routeRows(w).find((x) => x.id === "step")).toMatchObject({ n: 0, min: null, util: null, light: null });
    for (const s of stageRows(w)) for (const x of [...s.by, s.none, s.down, s.late]) expect(x === null || x === 0 || x >= 5).toBe(true);
  });
});

describe("מי רואה מה", () => {
  it("אין פילוח לפי מלווה: לא במטה, לא בדוחות", () => {
    const w = fresh();
    const names = w.comps.map((c) => c.name);
    const v = view(w, { id: "s", name: "s", role: "state" } as User);
    const all = JSON.stringify([routes(v), stages(v)]) + csv(REPORTS.find((r) => r.id === "care")!.rows(w, { month: -21 })) + csv(REPORTS.find((r) => r.id === "research")!.rows(w, { month: -21 }));
    expect(v.people.length).toBe(0);
    expect(routes(v)).toEqual(routeRows(w));
    expect(names.filter((n) => all.includes(n))).toEqual([]);
  });
  it("רק המלווה של האדם רושמת שלב, ליווי וזמן. הערכות לא נשלחות לטלפון שלו או למפעיל", () => {
    const w = fresh();
    const p = w.people.find((x) => x.comp === RONIT && x.stages?.length && x.work?.length && x.enr.some((e) => e.status === "active"))!;
    const as: Action[] = [{ t: "stage", pid: p.id, n: 3 }, { t: "spent", pid: p.id, k: "call", min: 5 }, { t: "track", pid: p.id, k: "full", why: "x" }];
    const u = (x: Partial<User>) => ({ id: "x", name: "x", ...x }) as User;
    const other = w.comps.find((c) => c.nb === "pz" && c.id !== RONIT)!.id;
    for (const a of as) expect([may(w, u({ role: "companion", comp: RONIT }), a), may(w, u({ role: "companion", comp: other }), a), may(w, u({ role: "citizen", pid: p.id }), a), may(w, u({ role: "ops", hq: true }), a), may(w, u({ role: "state" }), a)]).toEqual([true, false, false, false, false]);
    const me = view(w, u({ role: "citizen", pid: p.id })).people[0]!;
    expect([me.stages, me.work, me.route]).toEqual([undefined, undefined, undefined]);
    const prov = w.services.find((s) => p.enr.some((e) => e.status === "active" && e.svc === s.id))!.provider;
    const q = view(w, u({ role: "provider", prov })).people.find((x) => x.id === p.id)!;
    expect([q.stages, q.work, q.route, q.care]).toEqual([undefined, undefined, undefined, undefined]);
  });
});
