import { beforeAll, describe, expect, it } from "vitest";
import { may, view, type User } from "../src/engine/access";
import { active, check, counts, extraOf, grant, perMonth, priceOf, ptsOf, svcOf, tpl, util30, wallet } from "../src/engine/core";
import { COST, PRODUCT_CAP, QOL_CAP, T, WALLET } from "../src/engine/data";
import { checkFile, sample } from "../src/engine/intake";
import { kpis, levels } from "../src/engine/kpi";
import { ranked, recommend } from "../src/engine/match";
import { byNb } from "../src/engine/metrics";
import { gates, jobs, payBlock, payments, team, unassigned } from "../src/engine/ops";
import { breadth, contribLeft, discLevel, fund, mealBlock, mealQuota, outliers, reqs } from "../src/engine/policy";
import { csv, REPORTS } from "../src/engine/reports";
import { apply, create, HAIM } from "../src/engine/sim";
import { flag, nextMeasure } from "../src/engine/triage";
import type { Action, Person, World } from "../src/engine/types";
import { monthStart } from "../src/engine/util";

// ערכים לבדיקה בלבד. הם לא הערכים שנקבעו או הוצעו לתוכנית
const P = { reviewAfter: 60, discComp: 5, discMgr: 20, discShare: 0.5, meal12: 0.02, meal3: 0.04, mealWeeks: 4, contrib: 11, contribCap: 22, lightW: 0.5, sugDays: 14, realize: 0.4, retain: 0.6 };
let base = "", plain = "";
const fresh = (): World => JSON.parse(base) as World;
beforeAll(() => { base = JSON.stringify(create(P)); plain = JSON.stringify(create()); }, 30000);
const calm = (w: World, f: (p: Person) => boolean = () => true) => w.people.find((p) => p.nb === "pz" && p.id !== HAIM && p.joined < -60 && !p.track && !p.disc && !flag(w, p) && !(w.ops.req ?? []).some((r) => r.pid === p.id) && f(p))!;
const svc = (w: World, key: string, nb = "pz") => { const s = w.services.find((x) => x.nb === nb && x.tpl === key); if (!s) throw new Error(`${nb} ${key}`); return s; };
const act = (w: World, a: Action) => apply(w, a);

describe("הרכב הסל", () => {
  it("760 הוא סל, ליווי, קהילה וניהול", () => {
    expect([COST.wallet, COST.companion, COST.community, COST.overhead]).toEqual([500, 181, 20, 59]);
    expect(COST.wallet + COST.companion + COST.community + COST.overhead).toBe(COST.total);
  });
  it("השתתפות עצמית: אפס בליבה ובמניעה, חמישית בחוגים, חצי באיכות חיים", () => {
    const w = fresh();
    const p = calm(w);
    for (const [k, r] of [["club", 0], ["gym", 0], ["bars", 0], ["choir", 0.2], ["art", 0.2], ["cafe", 0.5], ["groom", 0.5]] as const) {
      const s = svc(w, k);
      expect(extraOf(p, s) / priceOf(s)).toBeCloseTo(r, 1);
      expect(ptsOf(s) + extraOf(p, s)).toBe(priceOf(s));
    }
  });
  it("איכות חיים: עד 100 בחודש, בתדירות שנקבעה, ולא נספרת במימוש", () => {
    const w = fresh();
    const p = calm(w, (q) => wallet(w, q).free > 200);
    const u = util30(w, p);
    const go = (k: string) => act(w, { t: "enroll", pid: p.id, svc: svc(w, k).id, role: "citizen" });
    go("cafe"); go("groom"); go("flowers");
    // המימוש נרשם רק אחרי שהמפעיל אישר, אבל התקרה כבר סופרת את ההזמנה
    expect(p.led.some((l) => !counts(l) && l[0] === w.day)).toBe(false);
    expect(check(w, p, svc(w, "flowers"))?.code).toBe("cap");
    for (const e of [...p.enr]) if (e.order !== undefined) act(w, { t: "deliver", pid: p.id, eid: e.id, role: "provider" });
    const q = p.led.filter((l) => !counts(l) && l[0] >= monthStart(w.day)).reduce((a, l) => a + l[1], 0);
    expect(q).toBeGreaterThan(50);
    expect(q).toBeLessThanOrEqual(QOL_CAP);
    expect(check(w, p, svc(w, "flowers"))?.code).toBe("cap");
    expect(check(w, p, svc(w, "cafe"))?.code).toBe("every");
    expect(util30(w, p)).toBe(u);
  });
  it("איכות חיים וארוחות לא מופיעות בהמלצות ולא נספרות ברצפה", () => {
    const w = fresh();
    const p = calm(w);
    expect(recommend(w, p, 9).every((m) => tpl(m.s).cat !== "qol")).toBe(true);
    expect(ranked(w, p).some((m) => m.s.tpl === "meal")).toBe(false);
    expect(breadth(w)[0]!.types.some((t) => t.key === "meal" || t.key === "cafe")).toBe(false);
  });
  it("מוצרים: עד רבע מהסל הרבעוני", () => {
    const w = fresh();
    const p = calm(w, (q) => wallet(w, q).free > 330 && !q.enr.some((e) => tpl(svcOf(w, e.svc)).kind === "product"));
    act(w, { t: "enroll", pid: p.id, svc: svc(w, "bars").id, role: "citizen" });
    act(w, { t: "enroll", pid: p.id, svc: svc(w, "watch").id, role: "citizen" });
    expect(ptsOf(svc(w, "bars")) + ptsOf(svc(w, "watch"))).toBeLessThanOrEqual(PRODUCT_CAP);
    expect(check(w, p, svc(w, "aids"))?.code).toBe("cap");
  });
});

describe("מגוון ומחיר", () => {
  it("הרצפה נבדקת ברשות: קטגוריות ומפעילים לכל סוג שירות", () => {
    const w = fresh();
    const b = breadth(w);
    expect(b.length).toBe(1);
    expect(b[0]!.cats.every((c) => c.n >= 3)).toBe(true);
    expect(b[0]!.types.some((t) => t.n < 3)).toBe(true);
    for (const t of b[0]!.types) expect(t.n).toBe(new Set(w.services.filter((s) => s.tpl === t.key && !s.status).map((s) => s.provider)).size);
  });
  it("מחיר שחורג מהמקובל ברשות מגיע לרכז ולא חוסם", () => {
    const w = fresh();
    const x = outliers(w);
    expect(x.map((o) => `${o.s.nb}|${o.s.tpl}`)).toEqual(["bv|art"]);
    expect(jobs(w).some((j) => j.kind === "price")).toBe(true);
    expect(check(w, w.people.find((p) => p.nb === "bv")!, x[0]!.s)?.code).not.toBe("closed");
  });
});

describe("הנחות ותקציב קהילה", () => {
  it("מדרג: מלווה, רכז, רמה ארצית", () => {
    const w = fresh();
    const p = calm(w);
    expect([discLevel(w, p, 5), discLevel(w, p, 6), discLevel(w, p, 20), discLevel(w, p, 21)]).toEqual(["comp", "mgr", "mgr", "hq"]);
    act(w, { t: "disc", pid: p.id, pct: 5, why: "x" });
    expect(p.disc?.pct).toBe(5);
    act(w, { t: "disc", pid: p.id, pct: 20, why: "x" });
    expect(p.disc?.pct).toBe(5);
    const r = reqs(w).find((x) => x.pid === p.id)!;
    expect(r.at).toBe("mgr");
    act(w, { t: "reqset", id: r.id, ok: true });
    expect(p.disc?.pct).toBe(20);
  });
  it("כשהמדרג לא נקבע, כל הנחה עולה לרמה הארצית", () => {
    const w = JSON.parse(plain) as World;
    const p = calm(w);
    act(w, { t: "disc", pid: p.id, pct: 1, why: "x" });
    expect(p.disc).toBeUndefined();
    expect(reqs(w).find((r) => r.pid === p.id)!.at).toBe("hq");
  });
  it("הנחה יורדת מהאדם, מגיעה מתקציב הקהילה, והמפעיל מקבל את אותו סכום", () => {
    const w = fresh();
    const p = w.people.find((q) => q.nb === "pz" && active(q).some((e) => svcOf(w, e.svc).tpl === "choir" && q.hospital === undefined && e.start < 0))!;
    const e = active(p).find((x) => svcOf(w, x.svc).tpl === "choir")!;
    const s = svcOf(w, e.svc);
    p.disc = { pct: 20, by: "x", day: 0 };
    expect(extraOf(p, s)).toBe(0);
    const f = fund(w, "pz").free;
    act(w, { t: "roll", svc: s.id, day: 0, came: [e.id] });
    expect(p.sub!.at(-1)![1]).toBe(priceOf(s) - ptsOf(s));
    expect(fund(w, "pz").free).toBe(f - (priceOf(s) - ptsOf(s)));
    apply(w, { t: "tick", days: 1 });
    const line = payments(w, monthStart(0)).find((r) => r.prov === s.provider)!;
    expect(line.relief).toBeGreaterThan(0);
  });
  it("אי אפשר להוציא מתקציב הקהילה יותר ממה שיש", () => {
    const w = fresh();
    const f = fund(w, "tm");
    expect(f.total).toBe(w.people.filter((p) => p.nb === "tm" && p.joined <= 0).length * 20);
    act(w, { t: "comm", nb: "tm", sum: f.free + 1, what: "x" });
    expect(fund(w, "tm").free).toBe(f.free);
    act(w, { t: "comm", nb: "tm", sum: 100, what: "x" });
    expect(fund(w, "tm").free).toBe(f.free - 100);
  });
  it("תרומה לקהילה מוסיפה נקודות עד התקרה, מתקציב הקהילה", () => {
    const w = fresh();
    const p = calm(w, (q) => !q.bonus);
    for (let i = 0; i < 4; i++) act(w, { t: "contrib", pid: p.id, what: "cook" });
    expect(grant(w, p)).toBe(WALLET + 22);
    expect(contribLeft(w, p)).toBe(0);
    expect(fund(w, "pz").contrib).toBeGreaterThanOrEqual(22);
    const v = JSON.parse(plain) as World;
    act(v, { t: "contrib", pid: p.id, what: "cook" });
    expect(grant(v, v.people.find((x) => x.id === p.id)!)).toBe(WALLET);
  });
});

describe("ארוחות חמות", () => {
  it("רק דרך מלווה, במכסה לפי רמה, לזמן מוגבל ועם בחינה מחדש", () => {
    const w = fresh();
    const p = calm(w, (q) => q.level < 3 && !mealBlock(w, q));
    expect(check(w, p, svc(w, "meal"))?.code).toBe("gate");
    const full = calm(w, (q) => q.level < 3 && active(q).reduce((a, e) => a + (T[svcOf(w, e.svc).tpl]!.kind === "product" ? 0 : perMonth(svcOf(w, e.svc))), 0) > WALLET - 325);
    expect(mealBlock(w, full)).toContain("אין מקום בסל");
    act(w, { t: "meal", pid: full.id, why: "x" });
    expect(active(full).some((e) => svcOf(w, e.svc).tpl === "meal")).toBe(false);
    act(w, { t: "enroll", pid: p.id, svc: svc(w, "meal").id, role: "citizen" });
    expect(active(p).some((e) => svcOf(w, e.svc).tpl === "meal")).toBe(false);
    act(w, { t: "meal", pid: p.id, why: "אחרי ניתוח" });
    const e = active(p).find((x) => svcOf(w, x.svc).tpl === "meal")!;
    expect(e.until).toBe(28);
    const q = mealQuota(w, "pz", false);
    for (const x of w.people.filter((y) => y.nb === "pz" && y.level < 3)) if (!mealBlock(w, x)) act(w, { t: "meal", pid: x.id, why: "x" });
    expect(mealQuota(w, "pz", false).now).toBe(q.max);
    expect(w.people.some((y) => y.nb === "pz" && y.level === 3 && !mealBlock(w, y))).toBe(true);
    for (const y of w.people) expect(wallet(w, y).free).toBeGreaterThanOrEqual(0);
    w.day = 22; p.handled = undefined; p.snooze = undefined; p.hospital = undefined; p.callback = undefined;
    expect(flag(w, p)?.r).toBe("meal");
    w.day = 28;
    act(w, { t: "tick", days: 1 });
    expect(e.status).toBe("ended");
  });
  it("בלי מכסה שנקבעה, אין ארוחות", () => {
    const w = JSON.parse(plain) as World;
    expect(mealBlock(w, calm(w))).toBe("המכסה עוד לא נקבעה");
  });
});

describe("מסלולי ליווי ויציאה", () => {
  it("ליווי מצומצם רק אחרי חצי שנה, עם שיחה כל 90 יום", () => {
    const w = fresh();
    const p = calm(w);
    act(w, { t: "track", pid: p.id, k: "light" });
    expect(p.track).toBeUndefined();
    p.joined = -180;
    act(w, { t: "track", pid: p.id, k: "light" });
    expect(p.track?.k).toBe("light");
    p.stages = undefined; p.led = [[79, 300, "e"]]; p.enr = [{ id: "e", svc: svc(w, "club").id, start: 0, end: 80, status: "ended", by: "citizen", att: [[79, "came"]] }];
    w.day = 80;
    expect(flag(w, p)).toBeNull();
    w.day = 90;
    expect(flag(w, p)?.r).toBe("routine");
    act(w, { t: "callback", pid: p.id });
    expect(flag(w, p)?.r).toBe("callback");
  });
  it("ברמה 3 יש הערכת מצב אחרי שלושה חודשים, פעם אחת", () => {
    const w = fresh();
    const p = calm(w, (q) => q.level === 3);
    p.joined = w.day - 95; p.rev = undefined; p.track = undefined;
    expect(flag(w, p)?.r).toBe("level3");
    act(w, { t: "review", pid: p.id, res: "adapt", why: "עובד" });
    p.handled = undefined;
    expect(flag(w, p)?.r).not.toBe("level3");
  });
  it("מי שכמעט לא משתתף נבחן, והשהיה דורשת רכז ומסתיימת לבד", () => {
    const w = fresh();
    const p = calm(w);
    p.led = []; p.enr = []; p.rev = undefined; p.handled = w.day - 5;
    expect(flag(w, p)?.r).toBe("review");
    act(w, { t: "review", pid: p.id, res: "pause", why: "x" });
    expect(p.track).toBeUndefined();
    act(w, { t: "reqset", id: reqs(w).find((r) => r.pid === p.id)!.id, ok: true });
    expect(p.track).toEqual({ k: "pause", from: 0, until: 90 });
    expect(flag(w, p)).toBeNull();
    w.day = 84;
    expect(flag(w, p)?.r).toBe("back");
    w.day = 90;
    act(w, { t: "tick", days: 1 });
    expect(p.track).toBeUndefined();
  });
  it("יציאה סוגרת הרשמות, מפנה מקום, ושומרת את ההיסטוריה לתשלום ולמחקר", () => {
    const w = fresh();
    const m = monthStart(monthStart(w.day) - 1);
    const sum = () => payments(w, m).reduce((a, r) => a + r.sum, 0);
    const p = calm(w, (q) => active(q).some((e) => tpl(svcOf(w, e.svc)).kind === "group") && q.led.some((l) => l[0] >= m) && q.meas.length > 0);
    const s = svcOf(w, active(p).find((e) => tpl(svcOf(w, e.svc)).kind === "group")!.svc);
    const [taken, was, n] = [s.taken, sum(), byNb(w)[0]!.n];
    act(w, { t: "exit", pid: p.id, why: "moved" });
    expect(s.taken).toBe(taken - 1);
    expect(sum()).toBe(was);
    expect(byNb(w)[0]!.n).toBe(n - 1);
    expect(w.people).not.toContain(p);
    expect(csv(REPORTS.find((r) => r.id === "research")!.rows(w, { month: m }))).toContain("moved");
  });
  it("קובץ זכאות מעדכן רמה, ומעבר לרמה 4 מוציא מהתוכנית", () => {
    const w = fresh();
    const rows = checkFile(w, sample("pz", 5)).lines.flatMap((l) => (l.ok ? [l.ok] : []));
    act(w, { t: "import", nb: "pz", file: "a", rows, bad: 0 });
    const csvText = sample("pz", 5).split("\r\n");
    const set = (i: number, lv: string) => { const c = csvText[i]!.split(","); c[5] = lv; csvText[i] = c.join(","); };
    set(1, "2"); set(2, "4");
    const f = checkFile(w, csvText.join("\r\n"));
    expect(f.lines.flatMap((l) => (l.upd ? [l.upd.level] : []))).toEqual([2, 4]);
    act(w, { t: "import", nb: "pz", file: "b", rows: [], bad: 0, upd: f.lines.flatMap((l) => (l.upd ? [l.upd] : [])) });
    expect(w.people.find((p) => p.ext === "P-pz-500")!.level).toBe(2);
    expect(w.people.some((p) => p.ext === "P-pz-501")).toBe(false);
    expect(w.past!.at(-1)!.exit?.why).toBe("level");
  });
});

describe("צוות, הצעות ותשלום", () => {
  it("מלווה שסיימה: האנשים מחכים לשיבוץ, והשימור מתעדכן", () => {
    const w = fresh();
    const n = team(w, "pz").find((t) => t.c.id === "pz-c2")!.n;
    act(w, { t: "compend", comp: "pz-c2" });
    expect(unassigned(w, "pz").length).toBe(n);
    expect(jobs(w).some((j) => j.key === "assign|pz")).toBe(true);
    expect(kpis(w).find((k) => k.id === "retain")!.now).toBe("93%");
    act(w, { t: "tick", days: 7 });
  });
  it("הצעה מהשטח: סוג קיים אצל הרכז, סוג חדש רק בוועדה, ומפעיל חדש בלי מסמכים לא פותח קבוצה", () => {
    const w = fresh();
    const [a, b] = w.ops.sug!;
    act(w, { t: "sugset", id: b!.id, res: "ok", why: "" });
    expect(b!.st).toBe("open");
    act(w, { t: "sugset", id: b!.id, res: "committee", why: "" });
    act(w, { t: "sugset", id: b!.id, res: "ok", why: "" });
    expect(b!.st).toBe("ok");
    act(w, { t: "sugset", id: a!.id, res: "ok", why: "" });
    const n = w.services.length;
    act(w, { t: "svcadd", nb: "rm", tpl: "balance", provider: a!.name, days: [2], hour: "09:00", place: "x", walk: 5, cap: 12, start: 7 });
    expect(w.services.length).toBe(n);
  });
  it("תשלום שחזר אפשר לאשר שוב, ותשלום ששולם נסגר", () => {
    const w = fresh();
    const m = monthStart(monthStart(w.day) - 1);
    const r = payments(w, m).find((x) => !x.paid && !payBlock(x, true))!;
    const pay = () => act(w, { t: "pay", month: m, prov: r.prov, sum: 0 });
    pay();
    act(w, { t: "payref", month: m, prov: r.prov, ok: false, ref: "חשבון לא תקין" });
    expect(jobs(w).some((j) => j.kind === "back")).toBe(true);
    pay();
    act(w, { t: "payref", month: m, prov: r.prov, ok: true, ref: "A-1" });
    act(w, { t: "payref", month: m, prov: r.prov, ok: false, ref: "x" });
    expect(w.ops.pay[`${m}|${r.prov}`]).toMatchObject({ st: "paid", ref: "A-1", sum: r.sum });
  });
  it("שכונה בהקמה צריכה שלושה סוגי מוצרים, כמו בכל קטגוריה", () => {
    const w = fresh();
    const nb = w.nbs.find((n) => n.setup)!;
    expect(gates(w, nb).find((g) => g.k === "supply")!.done).toBe(true);
    w.services = w.services.filter((s) => !(s.nb === nb.id && s.tpl === "aids"));
    expect(gates(w, nb).find((g) => g.k === "supply")!.now).toContain("מוצרים");
  });
});

describe("מדידה", () => {
  it("שלושה חודשים אחרי הכניסה, ואז פעם בשנה", () => {
    const w = fresh();
    const p = calm(w);
    p.joined = 0;
    p.meas = [{ day: 3, by: "", a: [] }];
    expect(nextMeasure(p)).toBe(93);
    p.meas.push({ day: 95, by: "", a: [] });
    expect(nextMeasure(p)).toBe(365);
    p.meas.push({ day: 366, by: "", a: [] });
    expect(nextMeasure(p)).toBe(730);
  });
  it("מדדי ההפעלה מחושבים, ומה שלא הוכרע לא נצבע", () => {
    const k = kpis(JSON.parse(plain) as World);
    expect(k.filter((x) => x.target === "עוד לא נקבע").every((x) => x.ok === null)).toBe(true);
    expect(levels(fresh()).map((l) => l.level)).toEqual([1, 2, 3]);
    expect(levels(fresh()).every((l) => l.n > 20 && l.util > 0.2)).toBe(true);
  });
});

describe("הרשאות לכללים החדשים", () => {
  const pz: User = { id: "a", name: "", role: "ops", nbs: ["pz"] };
  const hq: User = { id: "b", name: "", role: "ops", hq: true };
  const fin: User = { id: "c", name: "", role: "ops", fin: true };
  const prof: User = { id: "d", name: "", role: "ops", prof: true };
  it("רכז מחליט רק במה שבסמכותו, כספים רק מאשרים תשלום", () => {
    const w = fresh();
    const mgr = w.ops.req!.find((r) => r.at === "mgr" && r.nb === "pz")!;
    const top = w.ops.req!.find((r) => r.at === "hq")!;
    expect([may(w, pz, { t: "reqset", id: mgr.id, ok: true }), may(w, pz, { t: "reqset", id: top.id, ok: true })]).toEqual([true, false]);
    expect([hq, prof].every((u) => may(w, u, { t: "reqset", id: top.id, ok: true }))).toBe(true);
    const pay: Action = { t: "pay", month: 0, prov: "x", sum: 1 };
    expect([pz, hq, fin, prof].map((u) => may(w, u, pay))).toEqual([false, true, true, false]);
    const cit: User = { id: "x", name: "", role: "citizen", pid: HAIM };
    for (const a of [{ t: "disc", pid: HAIM, pct: 5, why: "" }, { t: "meal", pid: HAIM, why: "" }, { t: "contrib", pid: HAIM, what: "led" }, { t: "exit", pid: HAIM, why: "asked" }] as Action[]) expect(may(w, cit, a)).toBe(false);
    expect(may(w, cit, { t: "appeal", pid: HAIM, why: "x", role: "citizen" })).toBe(true);
    expect(may(w, { id: "r", name: "", role: "companion", comp: "pz-c0" }, { t: "suggest", nb: "tm", name: "x", tpl: "gym", note: "" })).toBe(false);
  });
  it("מפעיל לא רואה הנחה, מסלול או תרומה. מטה לא רואה שמות בבקשות", () => {
    const w = fresh();
    const p = w.people.find((q) => active(q).some((e) => svcOf(w, e.svc).provider === "סטודיו תנועה"))!;
    p.disc = { pct: 30, by: "", day: 0 }; p.track = { k: "light", from: 0 }; p.bonus = [[0, 5, "led"]];
    const v = view(w, { id: "v", name: "", role: "provider", prov: "סטודיו תנועה" }).people.find((q) => q.id === p.id)!;
    expect([v.disc, v.track, v.bonus]).toEqual([undefined, undefined, undefined]);
    const st = view(w, { id: "s", name: "", role: "state" });
    expect(st.ops.req).toBeUndefined();
    expect(st.people.length + (st.past?.length ?? 0)).toBe(0);
    expect(kpis(st)).toEqual(kpis(w));
  });
});
