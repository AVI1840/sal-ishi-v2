// יוצר נתוני תרגול: שכונות, אנשים ושירותים בדויים, עם היסטוריה של כמה חודשים.
import type { Action, BarrierId, DocId, GoalId, Intake, Person, Policy, Provider, World } from "@sal-ishi/engine/types";
import { COMP_NAMES, LETTERS, NAMES, NBS, PLAN, priceFor, providerFor } from "./data";
import { DEFAULT_RULES, T } from "@sal-ishi/engine/data";
import { DOC_IDS, applyOps, approveRow, payments, provOf } from "@sal-ishi/engine/ops";
import { LEAD, scripted } from "./simulate";
import { apply, log, step } from "@sal-ishi/engine/world";
import { assignRoute, setCare, suggestStage } from "@sal-ishi/engine/care";
import { flag } from "@sal-ishi/engine/triage";
import { hash, monthStart, pct, rng, sum } from "@sal-ishi/engine/util";
import { open, sessions, tpl, util30 } from "@sal-ishi/engine/core";
import { svcOf } from "@sal-ishi/engine/core";
import "./simulate";
import { shaping } from "./shape";

export const START = -140;
const pick = <X,>(r: () => number, xs: readonly X[]) => xs[Math.floor(r() * xs.length)]!;

/** מקומות בקבוצה, אם הצורה של נתוני התרגול משנה אותם */
function seats(nb: string, key: string): { cap?: number } {
  const n = shaping()?.seats(nb, key) ?? 1;
  return n === 1 || T[key]!.kind === "product" ? {} : { cap: Math.round(T[key]!.cap * n) };
}

/** מה שסיפור כתוב מוסיף ליצירה */
export interface Script {
  cast(w: World): void;
  seed(w: World): void;
  history(w: World): void;
}

function makePeople(w: World) {
  const r = rng(20261222);
  for (const nb of NBS) {
    const used = new Set<string>(["חיים|כ"]);
    const comps = w.comps.filter((c) => c.nb === nb.id);
    const bank = nb.id === "bh" ? NAMES.ar : NAMES.he;
    for (let i = 0; i < nb.n; i++) {
      const g = r() < 0.36 ? "m" : "f";
      const level = (r() < 0.44 ? 1 : r() < 0.68 ? 2 : 3) as 1 | 2 | 3;
      const mob = level === 3 ? (r() < 0.3 ? "home" : r() < 0.6 ? "walker" : "walk") : level === 2 ? (r() < 0.38 ? "walker" : "walk") : r() < 0.1 ? "walker" : "walk";
      const goals: GoalId[] = [];
      const gw: GoalId[] = ["people", "people", "people", "move", "move", "move", "family", "calm", "learn", "create", "give"];
      while (goals.length < 3) {
        const x = pick(r, gw);
        if (!goals.includes(x)) goals.push(x);
      }
      const joined = Math.round(START + 4 + Math.pow(r(), 0.8) * 130);
      const bs: BarrierId[] = [];
      const cand: [BarrierId, number][] = [["alone", 0.33], ["fall", mob === "walk" ? 0.2 : 0.42], ["digital", 0.3], ["shy", 0.2], ["hours", 0.14], ["far", mob === "walk" ? 0.1 : 0.25], ["mood", 0.13]];
      for (const [b, p] of cand) if (bs.length < 3 && r() < p) bs.push(b);
      const age = Math.round(70 + level * 3 + r() * 14);
      let first = pick(r, bank[g]);
      let last = pick(r, LETTERS);
      while (used.has(`${first}|${last}`)) { first = pick(r, bank[g]); last = pick(r, LETTERS); }
      used.add(`${first}|${last}`);
      w.people.push({
        // מספר בדוי, כדי שאפשר להדגים חיוג וחיפוש
        phone: `050-555-${String(w.people.length % 10000).padStart(4, "0")}`,
        id: `${nb.id}-${String(i).padStart(3, "0")}`, first, last, g, age, level, nb: nb.id, comp: comps[i % comps.length]!.id,
        lang: nb.id === "bh" ? "ערבית" : r() < 0.2 ? "רוסית" : "עברית", mobility: mob, alone: r() < 0.55, morning: r() < 0.6, goals, barriers: bs.map((id) => ({ id, since: joined })),
        channel: r() < 0.58 ? "app" : "phone", joined, lastContact: joined, tries: 0, enr: [], led: [], dismissed: {}, share: r() < 0.6, meas: [],
      });
    }
  }
}

/** ahead: כמה ימים אחרי יום העוגן נמצא "היום". כשניתן, "החודש הקודם" נקבע לפיו, ואישורי התשלום נזרעים אחר כך */
export function create(policy?: Partial<Policy>, story?: Script, ahead?: number): World {
  const w: World = {
    day: START, nbs: structuredClone(NBS), ops: { prov: [], pay: {}, batches: [], nag: {} }, comps: [], services: [], people: [], log: [], rules: structuredClone(DEFAULT_RULES), decisions: [], asked: {}, last: null, seq: 0,
  };
  Object.assign(w.rules.policy, policy);
  for (const nb of NBS) COMP_NAMES[nb.id]!.forEach((name, i) => w.comps.push({ id: `${nb.id}-c${i}`, name, nb: nb.id, from: START }));
  for (const nb of NBS)
    PLAN[nb.id]!.forEach(([key, days, hour, walk, place], i) => {
      w.services.push({ id: `${nb.id}-s${i}`, tpl: key, nb: nb.id, days, hour, walk, place, provider: providerFor(key, nb.id), price: priceFor(key, nb.id), ...seats(nb.id, key), opened: START, cancelP: nb.id === "bv" && key === "club" ? 0.24 : 0.015, taken: 0 });
    });
  makePeople(w);
  story?.cast(w);
  // בנתוני ההדגמה כולם שויכו ביום ההצטרפות
  if (w.rules.policy.stepShare !== null) for (const p of w.people) { w.day = p.joined; assignRoute(w, p); }
  w.day = START;
  while (w.day < 0) step(w);
  story?.seed(w);
  // מגוון פניות בתיק של רונית
  const mine = w.people.filter((p) => p.comp === LEAD && !scripted(p.id) && p.hospital === undefined);
  const calm = mine.filter((p) => !flag(w, p));
  if (calm[1]) calm[1].callback = -1;
  if (calm[3]) Object.assign(calm[3], { joined: -181, handled: undefined, ...(w.rules.policy.stepShare !== null ? { route: { id: "full", day: -181 } } : {}) });
  if (calm[5]) Object.assign(calm[5], { joined: -15, meas: [], enr: [], led: [], handled: undefined, lastContact: -15 });
  if (calm[7]) calm[7].hospital = -1;
  // בקשות לשירות שאין בשכונה
  for (const nb of NBS)
    for (const key of ["talkgrp", "phone1", "phoneg", "choir", "chair", "balance", "memory", "give"]) {
      if (w.services.some((s) => s.nb === nb.id && s.tpl === key)) continue;
      const t = T[key]!;
      const n = w.people.filter((p) => p.nb === nb.id && p.mobility !== "home" && (open(p).some((b) => t.helps.includes(b)) || p.goals[0] && t.goals[0] === p.goals[0]) && hash("ask", p.id, key) < 0.3).length;
      if (n) w.asked[`${nb.id}|${key}`] = n;
    }
  w.log = w.log.filter((l) => !!l.pid && scripted(l.pid));
  story?.history(w);
  seedOps(w, ahead);
  seedIntake(w);
  seedPolicy(w);
  seedCare(w);
  if (ahead === undefined) seedPaid(w);
  return w;
}

const lastMonth = (ahead?: number) => (ahead === undefined ? monthStart(-1 - 21) : monthStart(monthStart(ahead) - 1));

/** אישורי התשלום של החודש הקודם. בסוף, אחרי כל שינוי בהיסטוריה, כי חשבון שאושר לא מחושב מחדש */
export function seedPaid(w: World, ahead?: number, open: string[] = []) {
  const pm = lastMonth(ahead);
  for (const r of payments(w, pm)) if (hash("paid", r.prov) < 0.6 && !r.gaps && !open.includes(r.prov)) { approveRow(w, r, "ניהול"); w.ops.pay[`${pm}|${r.prov}`]!.day = Math.max(-12, monthStart(ahead ?? 0)); }
}

/** מצב פתיחה של בקשות, הנחות, הצעות מהשטח ותקציב קהילה, בנתוני ההדגמה */
function seedPolicy(w: World) {
  const day = w.day;
  const calm = w.people.filter((p) => p.nb === "pz" && !scripted(p.id) && !flag(w, p) && p.joined < -60);
  const by = (c: string, i: number) => calm.filter((p) => p.comp === c)[i];
  const go = (d: number, a: Action) => { w.day = d; apply(w, a); };
  const [a, b, c, e] = [by("pz-c1", 0), by("pz-c2", 1), by(LEAD, 2), by("pz-c1", 3)];
  if (a) go(-3, { t: "disc", pid: a.id, pct: 25, why: "מקבלת הבטחת הכנסה" });
  if (b) go(-2, { t: "disc", pid: b.id, pct: 50, why: "מוכרת ברווחה" });
  if (c && w.rules.policy.contrib !== null) go(-6, { t: "contrib", pid: c.id, what: "led" });
  if (e) go(-1, { t: "review", pid: e.id, res: "pause", why: "נסיעה ארוכה לבן בחו״ל" });
  go(-9, { t: "suggest", nb: "rm", name: "חוג תנועה של שרה", tpl: "balance", note: "מדריכה מוסמכת מהשכונה, מקום ל-12" });
  go(-4, { t: "suggest", nb: "bh", name: "גינה קהילתית", tpl: "new", note: "שתילה יחד פעם בשבוע, ליד המרכז הקהילתי" });
  go(-8, { t: "comm", nb: "pz", sum: 640, what: "מפגש שכונתי, 32 משתתפים" });
  w.day = day;
  w.log = w.log.filter((l) => l.pid === undefined || scripted(l.pid) || w.people.find((p) => p.id === l.pid)?.comp === LEAD);
}

/** שלושה אנשים ותיקים אצל רונית: ירידה בליווי מצומצם, מועד מעבר לפי המסלול, וסימן לנסיגה */
function seedCare(w: World) {
  const day = w.day;
  const free = w.people.filter((p) => p.comp === LEAD && !scripted(p.id) && !flag(w, p) && p.level < 3 && p.joined < -90 && p.meas.length > 0 && p.enr.some((e) => e.status === "active" && e.att.length > 9));
  const at = (d: number, f: () => void) => { w.day = d; f(); };
  const older = (p: Person, n: number) => {
    // הרבעון הראשון משוכפל אחורה באותם ימים בשבוע, כדי שהרצף על ציר הזמן יהיה מלא
    for (let i = 0; i < n; i++) {
      for (const e of p.enr) if (e.att.length && tpl(svcOf(w, e.svc)).kind !== "product") { const x = e.att.filter((a) => a[0] < e.att[0]![0] + 91); e.att = [...x.map((a): (typeof x)[number] => [a[0] - 91, a[1]]), ...e.att]; e.start -= 91; p.led.push(...p.led.filter((l) => l[2] === e.id && l[0] < x[0]![0] + 91 && l[0] >= x[0]![0]).map((l): typeof l => [l[0] - 91, l[1], l[2]])); }
      p.joined -= 91;
    }
    p.led.sort((x, y) => x[0] - y[0]);
    p.meas[0]!.day = p.joined + 3;
    p.stages = [];
    p.calls = [p.joined + 2, ...(p.calls ?? [])];
    for (const [k, s] of [[30, 2], [118, 3], [206, 4]] as const) if (p.joined + k < -20) p.stages.push({ day: p.joined + k, n: s, sug: s, by: "רונית" });
  };
  const [a, b] = free;
  const c = free.slice(2).filter((p) => suggestStage(w, p).n >= 3).sort((x, y) => util30(w, y) - util30(w, x))[0];
  const drop = (p: Person, from: number, r: number) => { for (const e of p.enr) e.att = e.att.map((x) => (x[0] >= from && x[1] === "came" && hash("dr", p.id, x[0]) < r ? [x[0], "cancelled"] : x)); const ok = new Set(p.enr.flatMap((e) => e.att.filter((x) => x[1] === "came").map((x) => `${x[0]}|${e.id}`))); p.led = p.led.filter((l) => l[0] < from || ok.has(`${l[0]}|${l[2]}`)); };
  if (a) {
    older(a, 2);
    at(-74, () => setCare(w, a, "light", "לבקשת האדם. שגרה קבועה כבר שלושה חודשים", "רונית"));
    drop(a, -31, 0.72);
    Object.assign(a, { handled: -50, lastContact: -50, rev: -74 });
  }
  if (b) {
    older(b, 1);
    Object.assign(b, { joined: -181, handled: -20, lastContact: -20 });
    b.meas[0]!.day = -178;
    if (w.rules.policy.stepShare !== null) b.route = { id: "step", day: -181 };
  }
  if (c) {
    older(c, 2);
    if (c.route) c.route.id = "full";
    c.stages = [{ day: c.joined + 30, n: 2, sug: 2, by: "רונית" }, { day: -60, n: 4, sug: 3, by: "רונית", note: "שגרה קבועה, בלי עזרה" }];
    c.barriers = [...c.barriers.map((x) => ({ ...x, solved: x.solved ?? -90 })), { id: "mood", since: -12 }];
    c.meas.push({ ...structuredClone(c.meas[0]!), day: c.joined + 95, sat: 2 });
    Object.assign(c, { handled: -30, lastContact: -30 });
  }
  w.day = day;
}

/** ששה אנשים שנקלטו אתמול ועוד לא שובצו, ושכונה אחת באמצע הקמה */
function seedIntake(w: World) {
  const r = rng(77);
  const mk = (nb: string, i: number): Intake => {
    const g = r() < 0.4 ? "m" : "f";
    return { ext: `P-${nb}-${100 + i}`, first: pick(r, NAMES.he[g]), last: pick(r, LETTERS), g, age: 74 + Math.floor(r() * 14), level: (1 + Math.floor(r() * 3)) as 1 | 2 | 3, lang: r() < 0.25 ? "רוסית" : "עברית", phone: `050-555-0${String(100 + i).slice(-3)}`, alone: r() < 0.5, mobility: r() < 0.3 ? "walker" : "walk" };
  };
  const day = w.day;
  w.day = -1;
  applyOps(w, { t: "import", nb: "tm", file: "זכאות 21.12", bad: 1, rows: Array.from({ length: 6 }, (_, i) => mk("tm", i)) });
  w.day = -34;
  applyOps(w, { t: "nbadd", name: "שכונה ו'", n: 180, opens: 27, lang: "עברית", copy: "tm" });
  const nb = w.nbs[w.nbs.length - 1]!;
  nb.setup!.checks = { deal: -30, privacy: -18 };
  applyOps(w, { t: "compadd", nb: nb.id, name: "אורלי" });
  applyOps(w, { t: "compadd", nb: nb.id, name: "דינה" });
  w.day = day;
}

/** מצב פתיחה של התפעול בנתוני ההדגמה */
export function seedOps(w: World, ahead?: number) {
  const names = [...new Set(w.services.map((s) => s.provider))];
  w.ops.prov = names.map((name, i) => {
    const docs: Provider["docs"] = {};
    for (const d of DOC_IDS) docs[d] = 60 + Math.floor(hash("doc", name, d) * 260);
    return { id: `v${i}`, name, docs };
  });
  const set = (name: string, d: DocId, u?: number) => { const p = provOf(w, name); if (p) { if (u === undefined) delete p.docs[d]; else p.docs[d] = u; } };
  set("מתנדבי הרובע", "insurance", -2);
  set("קול בשישים", "agreement", 9);
  set("מנוע חשיבה", "staff", 21);
  const pm = lastMonth(ahead);
  // בנובמבר נשאר מפגש אחד בלי דיווח, ולכן התשלום של המפעיל הזה תקוע
  const g = w.services.find((s) => s.nb === "pz" && s.tpl === "gym")!;
  const gd = sessions(g, pm + 14, pm + 21)[0]!;
  for (const p of w.people) for (const e of p.enr) if (e.svc === g.id) { e.att = e.att.filter((a) => a[0] !== gd); p.led = p.led.filter((l) => !(l[0] === gd && l[2] === e.id)); }
}
