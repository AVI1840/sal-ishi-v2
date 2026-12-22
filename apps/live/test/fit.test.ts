import { describe, expect, it } from "vitest";
import { may, view, type User } from "../src/engine/access";
import { active, check, person, sessions, svcOf, wallet } from "../src/engine/core";
import { BODY } from "../src/engine/data";
import { alternatives, cases, CASE, fair, NOPES, others, orders, overs, ready, toAsk } from "../src/engine/fit";
import { match, ranked, recommend } from "../src/engine/match";
import { jobs, payments } from "../src/engine/ops";
import { whyFor, whyMine } from "../src/engine/reason";
import { apply, create, HAIM, RONIT } from "../src/engine/sim";
import { flag } from "../src/engine/triage";
import type { Action, Person, World } from "../src/engine/types";
import { monthStart } from "../src/engine/util";

const base = create();
const fresh = (): World => structuredClone(base);
const act = (w: World, a: Action) => apply(w, a);
const calm = (w: World, f: (p: Person) => boolean = () => true) => w.people.find((p) => p.nb === "pz" && p.id !== HAIM && p.joined < -40 && p.goals.length && p.hospital === undefined && p.mobility === "walk" && f(p))!;
const newbie = (w: World) => { const p = calm(w); Object.assign(p, { goals: [], barriers: [], enr: [], meas: [], limit: undefined, comp: RONIT, assigned: w.day }); return p; };

describe("למה זה בסל", () => {
  it("כל שירות נשמר עם מי בחר, מה הוביל לזה ולפי איזו גרסה", () => {
    const w = fresh();
    for (const p of w.people) for (const e of p.enr) expect(e.sel, e.id).toMatchObject({ v: expect.any(Number), by: expect.stringMatching(/self|comp|sys/) });
    const p = calm(w, (q) => recommend(w, q, 1).length > 0);
    const m = recommend(w, p, 1)[0]!;
    act(w, { t: "enroll", pid: p.id, svc: m.s.id, role: "citizen", rec: true });
    expect(p.enr.at(-1)!.sel!.by).toBe("sys");
    expect(whyMine(p.enr.at(-1)!.sel!, "רונית")).toMatch(/^המערכת הציעה.*אישרת\.$/);
  });
  it("הסיבה לא משתנה כשהמטרות או הכללים משתנים", () => {
    const w = fresh();
    const p = calm(w, (q) => active(q).length > 0);
    const was = whyFor(p, active(p)[0]!.sel!);
    act(w, { t: "goals", pid: p.id, goals: ["give"], barriers: [], role: "citizen" });
    act(w, { t: "rules", rules: { redFlag: 0.3 }, label: "x" });
    expect(whyFor(p, active(p)[0]!.sel!)).toBe(was);
  });
});

describe("בטיחות", () => {
  const w = fresh();
  const p = newbie(w);
  act(w, { t: "welcome", pid: p.id, goals: ["move", "people"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "app", avoid: true });
  it("מי שאמרו לו להימנע לא מקבל פעילות גופנית, גם לא בבחירה של המלווה", () => {
    expect(ranked(w, p).some((m) => BODY.has(m.s.tpl))).toBe(false);
    expect(others(w, p, []).some((m) => BODY.has(m.s.tpl))).toBe(false);
    const gym = w.services.find((s) => s.nb === "pz" && BODY.has(s.tpl))!;
    expect(check(w, p, gym)?.code).toBe("safe");
    act(w, { t: "enroll", pid: p.id, svc: gym.id, role: "companion", over: "knows" });
    expect(p.enr).toHaveLength(0);
  });
  it("הבירור מופיע אצל המלווה עד שנסגר, ואז הפעילות חוזרת", () => {
    act(w, { t: "tick", days: 1 });
    expect(flag(w, p)?.r).toBe("safe");
    act(w, { t: "talk", pid: p.id, note: "", barriers: [], fixes: [], consent: "voice" });
    act(w, { t: "tick", days: 1 });
    expect(flag(w, p)?.r).toBe("safe");
    act(w, { t: "limit", pid: p.id, st: "ok" });
    expect(flag(w, p)?.r).not.toBe("safe");
    expect(ranked(w, p).some((m) => BODY.has(m.s.tpl))).toBe(true);
  });
  it("ההנחיה לא מגיעה לרכז, למפעיל או למטה", () => {
    act(w, { t: "limit", pid: p.id, st: "no" });
    for (const u of [{ id: "m", name: "m", role: "ops", nbs: ["pz"] }, { id: "s", name: "s", role: "state" }, { id: "v", name: "v", role: "provider", prov: w.services[0]!.provider }] as User[]) expect(JSON.stringify(view(w, u).people)).not.toContain('"limit":{');
  });
});

describe("התאמה", () => {
  it("העדפת שעה משנה את הסדר, לא את הסינון", () => {
    const w = fresh();
    const p = calm(w);
    const n = ranked(w, p).length;
    act(w, { t: "prefs", pid: p.id, prefs: { when: "pm" }, role: "citizen" });
    const am = w.services.find((s) => s.nb === "pz" && s.hour === "09:00")!;
    const fit = match(w, p, am).layers[2]!;
    expect(ranked(w, p)).toHaveLength(n);
    expect(fit.text).toContain("לא אחר הצהריים");
    act(w, { t: "prefs", pid: p.id, prefs: { when: "am" }, role: "citizen" });
    expect(match(w, p, am).layers[2]!.score).toBeGreaterThan(fit.score);
  });
  it("לכל סיבה עד שתי חלופות, פנויות, שעונות עליה", () => {
    const w = fresh();
    let any = 0;
    for (const p of w.people.filter((q) => q.nb === "pz" && active(q).length).slice(0, 60))
      for (const why of NOPES) {
        const e = active(p)[0]!;
        const s = svcOf(w, e.svc);
        const xs = alternatives(w, p, s.id, why, e.id);
        expect(xs.length).toBeLessThanOrEqual(2);
        any += xs.length;
        for (const m of xs) {
          expect(check(w, p, m.s, e.id)).toBeNull();
          if (why === "far") expect(m.s.walk < s.walk || !m.s.walk).toBe(true);
          if (why === "time") expect(Number(m.s.hour.slice(0, 2)) < 13).not.toBe(Number(s.hour.slice(0, 2)) < 13);
          if (why === "dull" || why === "hard") expect(m.s.tpl).not.toBe(s.tpl);
        }
      }
    expect(any).toBeGreaterThan(50);
  });
  it("החלפה מסיימת את הישן, פותחת את החדש, ולא חורגת מהסל", () => {
    const w = fresh();
    const p = calm(w, (q) => active(q).some((e) => alternatives(w, q, e.svc, "dull", e.id).length > 0));
    const e = active(p).find((x) => alternatives(w, p, x.svc, "dull", x.id).length > 0)!;
    const to = alternatives(w, p, e.svc, "dull", e.id)[0]!.s;
    act(w, { t: "swap", pid: p.id, eid: e.id, svc: to.id, why: "dull", role: "citizen" });
    expect(e.status).toBe("ended");
    expect(p.enr.at(-1)).toMatchObject({ svc: to.id, status: "active", sel: { by: "self" } });
    expect(wallet(w, p).free).toBeGreaterThanOrEqual(0);
  });
  it("בחירה של המלווה מעבר להמלצה נשמרת עם סיבה ונספרת במטה", () => {
    const w = fresh();
    const p = calm(w, (q) => others(w, q, recommend(w, q, 3).map((m) => m.s.id)).some((m) => !m.block));
    const m = others(w, p, recommend(w, p, 3).map((x) => x.s.id)).find((x) => !x.block)!;
    act(w, { t: "propose", pid: p.id, svc: m.s.id, over: "asked" });
    expect(p.enr.at(-1)!.sel!.over).toBe("asked");
    expect(overs(w).find((x) => x.k === "asked")!.n).toBe(1);
  });
  it("הוגנות: כל קבוצה מול כל השאר, וקבוצה קטנה בלי ערכים", () => {
    const w = fresh();
    const xs = fair(w);
    expect(xs.map((x) => x.dim)).toContain("שפה");
    for (const x of xs) if (x.n < 5) expect(x.fast).toBeNull();
    const st = view(w, { id: "s", name: "s", role: "state" });
    expect(fair(st)).toEqual(xs);
    expect(st.people).toHaveLength(0);
  });
});

describe("אחרי המפגש", () => {
  it("שואלים פעם אחת, ולא אחרי כל מפגש", () => {
    const w = fresh();
    const p = w.people.find((q) => toAsk(w, q))!;
    const a = toAsk(w, p)!;
    act(w, { t: "felt", pid: p.id, eid: a.e.id, day: a.day, v: 2 });
    expect(toAsk(w, p)?.e.id).not.toBe(a.e.id);
  });
  it("משהו לא היה בסדר: נפתחת פנייה לרכז, והמלווה מתקשרת", () => {
    const w = fresh();
    const p = w.people.find((q) => toAsk(w, q))!;
    const a = toAsk(w, p)!;
    act(w, { t: "felt", pid: p.id, eid: a.e.id, day: a.day, v: 0, bad: true });
    const c = cases(w, p.nb)[0]!;
    expect(c).toMatchObject({ k: "complaint", pid: p.id });
    expect(flag(w, p)?.r).toBe("callback");
    expect(jobs(w).some((j) => j.case === c.id && j.when === 0)).toBe(true);
    act(w, { t: "caseset", id: c.id, res: "prov" });
    expect(cases(w)).toHaveLength(0);
  });
});

describe("אירועים והרחבה", () => {
  it("אירוע בטיחות פתוח חוסם את ההרחבה, וסגירה משחררת", () => {
    const w = fresh();
    act(w, { t: "case", nb: "pz", k: "fall", role: "companion", pid: calm(w).id });
    const at = () => ready(w).find((x) => x.nb === "pz")!.cs.find((c) => c.k === "safe")!.ok;
    expect(CASE.fall.urgent).toBe(true);
    expect(at()).toBe(false);
    act(w, { t: "caseset", id: cases(w)[0]!.id, res: "care" });
    expect(at()).toBe(true);
  });
  it("סף שעוד לא נקבע לא נצבע ולא חוסם", () => expect(ready(fresh()).every((x) => x.cs.find((c) => c.k === "out")!.ok === null)).toBe(true));
});

describe("מפעיל", () => {
  it("אין נקודות ואין תשלום לפני אספקה", () => {
    const w = fresh();
    const s = w.services.find((x) => x.nb === "pz" && x.tpl === "watch")!;
    const p = calm(w, (q) => !check(w, q, s));
    const led = p.led.length, free = wallet(w, p).free, m = monthStart(w.day);
    const sum = () => payments(w, m).find((r) => r.prov === s.provider)?.sum ?? 0;
    const was = sum();
    act(w, { t: "enroll", pid: p.id, svc: s.id, role: "citizen" });
    expect(p.led).toHaveLength(led);
    expect(wallet(w, p).free).toBeLessThan(free);
    expect(sum()).toBe(was);
    const e = orders(w, (x) => x.id === s.id)[0]!.e;
    act(w, { t: "deliver", pid: p.id, eid: e.id, role: "provider" });
    expect(p.led).toHaveLength(led + 1);
    expect(e.order).toBeUndefined();
    act(w, { t: "tick", days: 1 });
    expect(payments(w, m).find((r) => r.prov === s.provider)!.lines.find((l) => l.s.id === s.id)!.came).toBeGreaterThan(0);
    expect(sum()).toBeGreaterThan(was);
  });
  it("ביטול הזמנה לפני אספקה לא עולה נקודות", () => {
    const w = fresh();
    const s = w.services.find((x) => x.nb === "pz" && x.tpl === "watch")!;
    const p = calm(w, (q) => !check(w, q, s));
    const free = wallet(w, p).free;
    act(w, { t: "enroll", pid: p.id, svc: s.id, role: "citizen" });
    act(w, { t: "leave", pid: p.id, eid: p.enr.at(-1)!.id, role: "citizen" });
    expect(wallet(w, p).free).toBe(free);
  });
  it("ביטול מפגש מראש: הנקודות נשארות, ואין נוכחות לדווח", () => {
    const w = fresh();
    const p = calm(w, (q) => active(q).some((e) => svcOf(w, e.svc).hour));
    const e = active(p).find((x) => svcOf(w, x.svc).hour)!;
    const s = svcOf(w, e.svc);
    const d = sessions(s, w.day + 1, w.day + 9)[0]!;
    act(w, { t: "svcoff", svc: s.id, day: d, role: "provider" });
    expect(e.att.find((a) => a[0] === d)?.[1]).toBe("provider");
    expect(sessions(s, d, d + 1)).toHaveLength(0);
    act(w, { t: "tick", days: d - w.day + 1 });
    expect(p.led.some((l) => l[0] === d && l[2] === e.id)).toBe(false);
  });
});

describe("יומן המלווה", () => {
  it("מי שנקבע לו מועד יורד מהרשימה וחוזר ביום הזה", () => {
    const w = fresh();
    const p = newbie(w);
    expect(flag(w, p)?.r).toBe("new");
    act(w, { t: "book", pid: p.id, day: w.day + 2, k: "visit" });
    expect(flag(w, p)).toBeNull();
    act(w, { t: "tick", days: 2 });
    expect(flag(w, p)?.r).toBe("booked");
  });
});

describe("מי רשאי", () => {
  const w = fresh();
  const p = calm(w, (q) => active(q).length > 0 && q.comp !== RONIT);
  const q = calm(w, (x) => x.id !== p.id);
  const e = active(p)[0]!;
  const me: User = { id: "a", name: "a", role: "citizen", pid: p.id };
  const prov: User = { id: "v", name: "v", role: "provider", prov: svcOf(w, e.svc).provider };
  const other = w.services.find((s) => s.provider !== prov.prov)!;
  it("אזרח פועל רק בתיק שלו", () => {
    expect(may(w, me, { t: "swap", pid: p.id, eid: e.id, svc: e.svc, role: "citizen" })).toBe(true);
    expect(may(w, me, { t: "felt", pid: q.id, eid: e.id, day: 0, v: 2 })).toBe(false);
    expect(may(w, me, { t: "limit", pid: p.id, st: "ok" })).toBe(false);
    expect(may(w, me, { t: "caseset", id: "x", res: "prov" })).toBe(false);
  });
  it("מפעיל מבטל ומדווח רק בקבוצות שלו, בלי שם של אדם", () => {
    expect(may(w, prov, { t: "svcoff", svc: e.svc, day: w.day + 1, role: "provider" })).toBe(true);
    expect(may(w, prov, { t: "svcoff", svc: other.id, day: w.day + 1, role: "provider" })).toBe(false);
    expect(may(w, prov, { t: "case", nb: p.nb, svc: e.svc, k: "fall", role: "provider" })).toBe(true);
    expect(may(w, prov, { t: "case", nb: p.nb, svc: e.svc, k: "fall", role: "provider", pid: p.id })).toBe(false);
  });
  it("רכז סוגר אירועים רק בשכונות שלו", () => {
    act(w, { t: "case", nb: "tm", k: "harm", role: "ops" });
    const id = cases(w, "tm")[0]!.id;
    expect(may(w, { id: "m", name: "m", role: "ops", nbs: ["pz"] }, { t: "caseset", id, res: "prov" })).toBe(false);
    expect(may(w, { id: "m", name: "m", role: "ops", nbs: ["tm"] }, { t: "caseset", id, res: "prov" })).toBe(true);
    expect(view(w, { id: "m", name: "m", role: "ops", nbs: ["pz"] }).ops.cases ?? []).toHaveLength(0);
    expect(view(w, prov).ops.cases).toBeUndefined();
  });
});
