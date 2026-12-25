// תמונת המטה: הכול מחושב מאותם אירועים שהמלווה והאזרח רואים, ומוצג מצטבר בלבד.
import { allTpl } from "./catalog";
import { ASK, BASE, CAT_IDS, CATS, FLOOR, MEASURE_EVERY, SMALL, T, TPL, WALLET, COST } from "./data";
import { active, came, capOf, counts, live, runs, svcOf, tpl, course, util30, isOff } from "./core";
import { cancelRate, waiting } from "./world";
import { kept } from "./match";
import { flag, REASON } from "./triage";
import type { BarrierId, Cat, Decision, World } from "./types";
import { agg } from "./agg";
import { dm, num, pct } from "./util";

export const cell = (n: number) => (n > 0 && n < SMALL ? `פחות מ-${SMALL}` : num(n));

export { agg };

export interface NbStat {
  id: string;
  name: string;
  n: number;
  active: number;
  util: number;
  prev: number;
  low: number;
  wait: number;
  load: number;
  late: number;
  first: number;
}
function utilOf(w: World, pid: (p: World["people"][number]) => boolean, end: number) {
  let u = 0;
  let n = 0;
  for (const p of w.people) {
    if (p.joined > end - 30 || !pid(p)) continue;
    n++;
    for (const l of p.led) if (l[0] >= end - 30 && l[0] < end && counts(l)) u += l[1];
  }
  return n ? u / (n * WALLET) : 0;
}
export const byNb = agg("byNb", (w: World): NbStat[] => {
  return live(w).map((nb) => {
    const ps = w.people.filter((p) => p.nb === nb.id && p.joined <= w.day);
    let low = 0, wait = 0, late = 0, act = 0;
    const firsts: number[] = [];
    for (const p of ps) {
      if (came(p, w.day - 30, w.day) >= 2) act++;
      const f = flag(w, p);
      if (f && REASON[f.r].tone !== "blue" && f.due < w.day) late++;
      let u = 0;
      for (const l of p.led) if (l[0] >= w.day - 30 && counts(l)) u += l[1];
      if (p.joined <= w.day - 35 && u / WALLET < w.rules.redFlag) low++;
      wait += p.enr.filter((e) => e.status === "wait").length;
      let m = Infinity;
      for (const e of p.enr) for (const a of e.att) if (a[1] === "came") { m = Math.min(m, a[0]); break; }
      if (m < Infinity) firsts.push(m - p.joined);
    }
    firsts.sort((a, b) => a - b);
    return {
      id: nb.id, name: nb.name, n: ps.length, active: act, util: utilOf(w, (p) => p.nb === nb.id, w.day), prev: utilOf(w, (p) => p.nb === nb.id, w.day - 28), low, wait, late,
      load: Math.round(ps.length / Math.max(1, w.comps.filter((c) => c.nb === nb.id).length)), first: firsts[Math.floor(firsts.length / 2)] ?? 0,
    };
  });
});
export interface NbField {
  id: string;
  name: string;
  /** null: מוסתר, כדי שאי אפשר יהיה לחשב תא קטן מהסכום */
  moving: number | null;
  need: number | null;
  start: number | null;
}
/** כמה ימים בתוכנית לפני שאפשר לדעת אם מישהו צריך יד */
const SETTLED = 35;
/** לכל שכונה: בתנועה, צריכים יד ובהתחלה. יחד כל המשתתפים */
export const field = agg("field", (w: World): NbField[] =>
  live(w).map((nb) => {
    const ps = w.people.filter((p) => p.nb === nb.id && p.joined <= w.day);
    const old = ps.filter((p) => p.joined <= w.day - SETTLED);
    const need = old.filter((p) => util30(w, p) < w.rules.redFlag).length;
    return { id: nb.id, name: nb.name, moving: old.length - need, need, start: ps.length - old.length };
  }));
/** תא קטן מוצג כ"פחות מ-SMALL". תא נוסף מוסתר לגמרי, כי הסכום ומספר מי שצריכים יד כבר ידועים */
export function hide(x: NbField): NbField {
  const keys = ["moving", "need", "start"] as const;
  const small = keys.filter((k) => x[k]! > 0 && x[k]! < SMALL);
  if (!small.length) return x;
  const also = small.length > 1 ? keys.filter((k) => !small.includes(k)) : [small[0] === "moving" ? "start" as const : "moving" as const];
  return { ...x, ...Object.fromEntries(small.map((k) => [k, 1])), ...Object.fromEntries(also.map((k) => [k, null])) };
}
export const trend = agg("trend", (w: World) => Array.from({ length: 12 }, (_, i) => { const d = w.day - (11 - i) * 7; return { d, u: utilOf(w, () => true, d) }; }));

export interface Supply {
  nb: string;
  cat: Cat;
  n: number;
  seats: number;
  taken: number;
  wait: number;
  asked: number;
  ok: boolean;
}
export const supply = agg("supply", (w: World): Supply[] => {
  const out: Supply[] = [];
  for (const nb of live(w))
    for (const cat of CAT_IDS) {
      const ss = w.services.filter((s) => s.nb === nb.id && tpl(s).cat === cat && BASE(tpl(s)) && runs(w, s));
      let wait = 0, asked = 0;
      for (const t of allTpl(w)) if (t.cat === cat && BASE(t)) { wait += waiting(w, nb.id, t.key); asked += w.asked[`${nb.id}|${t.key}`] ?? 0; }
      const n = new Set(ss.map((s) => s.tpl)).size;
      const need = FLOOR;
      out.push({ nb: nb.id, cat, n, seats: ss.reduce((a, s) => a + capOf(s), 0), taken: ss.reduce((a, s) => a + s.taken, 0), wait, asked, ok: n >= need });
    }
  return out;
});

export interface Need {
  key: string;
  title: string;
  why: string;
  facts: [string, string][];
  yes: string;
  then: string;
  cost: string;
  owner: string;
  size: number;
  /** לפני ואחרי צפוי. רק כשאפשר לחשב אותו מהמספרים עצמם */
  shift?: { label: string; from: number; to: number; max: number };
}
/** כמה בקשות בלי מענה מספיקות להחלטה בכל מקרה */
export const BIG_ASK = 20;
/** מה דורש החלטה. כל כרטיס נגזר מהנתונים של אותו יום, ונעלם כשהבעיה נפתרת או כשהוחלט. */
export const needs = agg("needs", (w: World): Need[] => {
  const out: Need[] = [];
  const done = (key: string) => w.decisions.some((d) => d.key === key && (d.choice !== "later" || d.check > w.day));
  const nm = (id: string) => w.nbs.find((n) => n.id === id)!.name;
  const sup = supply(w);
  for (const nb of live(w))
    for (const t of allTpl(w)) {
      if (t.kind === "product" || !BASE(t)) continue;
      const wt = waiting(w, nb.id, t.key);
      const ask = w.asked[`${nb.id}|${t.key}`] ?? 0;
      const c = sup.find((x) => x.nb === nb.id && x.cat === t.cat)!;
      const have = w.services.filter((s) => s.nb === nb.id && s.tpl === t.key && s.status !== "closed");
      if (isOff(w, "map") || done(`open|${nb.id}|${t.key}`)) continue;
      // ביקוש גדול מגיע להחלטה גם כשהתחום כבר עומד במינימום
      if (wt + ask < 7 || (!wt && c.ok && ask < BIG_ASK)) continue;
      const month = Math.round(4.33 * t.price * Math.min(t.cap, wt + ask));
      // קבוצה אחת נוספת: מי שלא ייכנס אליה נשאר בלי מענה. כשאחד המספרים קטן לא מציגים, כדי שלא יתגלה
      const small = (n: number) => n > 0 && n < SMALL;
      const shift = small(wt) || small(ask) ? undefined : { label: "בלי מענה", from: wt + ask, to: Math.max(0, wt + ask - t.cap), max: wt + ask };
      out.push({
        ...(shift ? { shift } : {}),
        key: `open|${nb.id}|${t.key}`, title: wt ? `${nm(nb.id)}: ממתינים ל${t.short}` : `${nm(nb.id)}: אין ${t.short}`, size: wt * 1.6 + ask + (c.ok ? 0 : 12),
        why: wt ? `${num(wt)} אנשים מחכים, והקבוצה הקיימת מלאה.` : `${num(ask)} ביקשו ואין בשכונה.${c.ok ? "" : ` ${CATS[t.cat].name}: ${c.n} מתוך ${FLOOR} שירותים נדרשים.`}`,
        facts: [["ממתינים", cell(wt)], ["ביקשו ואין", cell(ask)], ["תפוסה", have.length ? `${have.reduce((a, s) => a + s.taken, 0)}/${have.reduce((a, s) => a + capOf(s), 0)}` : "אין שירות"], ["התמדה", pctN(kept(w, t.key))]],
        yes: "לאשר קבוצה נוספת", then: `הרשות פותחת קבוצה עד ${dm(w.day + 14)}. הממתינים מקבלים הצעה, ובודקים שוב ב-${dm(w.day + 28)}.`, cost: `עד ${num(month)} ₪ בחודש, מתוך הארנקים הקיימים`, owner: "הרשות המקומית",
      });
    }
  for (const nb of live(w)) {
    const cs = w.comps.filter((c) => c.nb === nb.id).length;
    const load = Math.round(w.people.filter((p) => p.nb === nb.id && p.joined <= w.day).length / cs);
    const key = `load|${nb.id}|`;
    if (load <= w.rules.caseload || done(key)) continue;
    const s = byNb(w).find((x) => x.id === nb.id)!;
    const next = Math.round((load * cs) / (cs + 1));
    out.push({
      shift: { label: "אנשים למלווה", from: load, to: next, max: Math.max(load, w.rules.caseload) },
      key, title: `${nb.name}: עומס על המלוות`, size: 34, why: `${load} אנשים למלווה, מעל התקן של ${w.rules.caseload}. ${cell(s.late)} פניות עברו את מועד הטיפול.`,
      facts: [["אנשים למלווה", String(load)], ["פניות באיחור", cell(s.late)], ["מימוש", pct(s.util)], ["דגל אדום", cell(s.low)]],
      yes: "לאשר מלווה נוספת", then: `מתחילה ב-${dm(w.day + 14)}. העומס יורד ל-${next}, ובודקים שוב ב-${dm(w.day + 42)}.`, cost: `${num(COST.companion * w.rules.caseload)} ₪ בחודש, מרכיב הליווי`, owner: "הרשות המקומית",
    });
  }
  for (const nb of live(w)) {
    const r = cancelRate(w, nb.id);
    const key = `cancel|${nb.id}|club`;
    if (r < 0.12 || done(key)) continue;
    out.push({
      key, title: `${nb.name}: מפעיל שמבטל מפגשים`, size: 22, why: `${pct(r)} ממפגשי המועדון בוטלו על ידי המפעיל בשישה שבועות. בשאר השכונות פחות מ-4%.`,
      facts: [["ביטולים", pct(r)], ["התמדה במועדון", pctN(keptNb(w, "club", nb.id))], ["משתתפים", cell(w.services.filter((s) => s.nb === nb.id && s.tpl === "club").reduce((a, s) => a + s.taken, 0))], ["חלופה", "אין"]],
      yes: "לפתוח בירור", then: `ועדת הסל קובעת יעד ביטולים למפעיל. בודקים שוב ב-${dm(w.day + 28)}.`, cost: "ללא עלות", owner: "ועדת הסל",
    });
  }
  if (!w.rules.learn && !done("learn||")) {
    const a = kept(w, "gym", "fall");
    const b = kept(w, "chair", "fall");
    if (a.n >= 10 && b.n >= 10 && b.kept / b.n - a.kept / a.n > 0.12)
      out.push({
        key: "learn||", title: "התאמה: ללמוד ממה שמחזיק", size: 26, why: `אצל מי שחושש ליפול, ${pct(b.kept / b.n)} התמידו בהתעמלות בישיבה לעומת ${pct(a.kept / a.n)} בהתעמלות רגילה. היום הדירוג לא יודע את זה.`,
        facts: [["בישיבה", `${b.kept}/${b.n}`], ["רגילה", `${a.kept}/${a.n}`], ["משקל בדירוג", `${w.rules.weights.social}%`], ["סוג ראיה", "קשר, לא סיבה"]],
        yes: "לעדכן את ההתאמה", then: "ההמלצות מתחשבות בהתמדה של אנשים עם אותו קושי. גרסת הכללים מתקדמת ואפשר לחזור.", cost: "ללא עלות", owner: "ועדת הסל",
      });
  }
  return out.sort((x, y) => y.size - x.size);
});
const pctN = (k: { n: number; kept: number }) => (k.n >= 10 ? pct(k.kept / k.n) : "מעט נתונים");
export function keptNb(w: World, key: string, nb: string) {
  let n = 0, k = 0;
  for (const p of w.people) if (p.nb === nb) for (const e of p.enr) {
    const c = course(p, e);
    if (!e.moved && tpl(svcOf(w, e.svc)).key === key && c.start <= w.day - 56 && c.att.length && e.status !== "wait") { n++; if (c.att.some((a) => a[1] === "came" && a[0] >= c.start + 49 && a[0] <= c.start + 77)) k++; }
  }
  return { n, kept: k };
}

export const outcome = agg("outcome", (w: World, d: Decision): { now: string; before: string; state: string } => {
  if (d.choice === "later") return { now: "", before: "", state: `חוזר לדיון ${dm(d.check)}` };
  if (d.metric === "wait") {
    const now = waiting(w, d.nb!, d.tpl!) + (w.asked[`${d.nb}|${d.tpl}`] ?? 0);
    return { before: `${d.before} חיכו`, now: `${now} מחכים`, state: w.day < d.day + 14 ? `פתיחה ${dm(d.day + 14)}` : "נפתח" };
  }
  if (d.metric === "caseload") return { before: `${d.before} למלווה`, now: `${Math.round(w.people.filter((p) => p.nb === d.nb).length / w.comps.filter((c) => c.nb === d.nb).length)} למלווה`, state: w.day < d.day + 14 ? `מתחילה ${dm(d.day + 14)}` : "בתפקיד" };
  if (d.metric === "cancel") return { before: pct(d.before), now: w.day <= d.day + 7 ? pct(d.before) : pct(cancelRate(w, d.nb!, "club", d.day + 7)), state: w.day < d.day + 7 ? "בבירור" : "סוכם יעד" };
  return { before: "כללי", now: "לפי קושי", state: `בודקים ${dm(d.check)}` };
}, (d) => d.id);

export const works = agg("works", (w: World, b: BarrierId | null) => {
  return allTpl(w).filter((t) => t.kind !== "product" && BASE(t)).map((t) => {
    const k = kept(w, t.key, b);
    let c = 0, m = 0;
    for (const p of w.people) if (!b || p.barriers.some((x) => x.id === b)) for (const e of p.enr) if (tpl(svcOf(w, e.svc)).key === t.key) for (const a of e.att) { if (a[1] === "came") c++; else if (a[1] === "missed") m++; }
    return { t, ...k, rate: k.n ? k.kept / k.n : 0, att: c + m ? c / (c + m) : 0 };
  }).sort((x, y) => (y.n >= 10 ? y.rate : -1) - (x.n >= 10 ? x.rate : -1));
});

/** הצריכה שנמדדה: כמה הרשמות וקבוצות יש היום בכל תחום, וגודל קבוצה ממוצע */
export const usage = agg("usage", (w: World) => {
  const n = w.people.filter((p) => p.joined <= w.day && p.enr.length).length;
  const cur: Record<Cat, number> = { belonging: 0, health_function: 0, resilience: 0, digital: 0, prevention_products: 0, qol: 0 };
  // מערכת שזה עתה הוקמה: עוד אין צריכה למדוד, ולכן יוצאים מהנחת פתיחה גלויה
  if (n < 100) return { n: 100, u: 0.7, assumed: true, cur: { belonging: 75, health_function: 90, resilience: 25, digital: 35, prevention_products: 0, qol: 0 } as Record<Cat, number>, grp: cur, avg: { belonging: 30, health_function: 24, resilience: 20, digital: 30, prevention_products: 1, qol: 1 } as Record<Cat, number> };
  const grp: Record<Cat, number> = { ...cur };
  const seats: Record<Cat, number> = { ...cur };
  for (const p of w.people) for (const e of active(p)) if (tpl(svcOf(w, e.svc)).kind !== "product" && BASE(tpl(svcOf(w, e.svc)))) cur[tpl(svcOf(w, e.svc)).cat]++;
  for (const s of w.services) if (tpl(s).kind !== "product" && BASE(tpl(s)) && runs(w, s)) { grp[tpl(s).cat]++; seats[tpl(s).cat] += capOf(s); }
  const nb = byNb(w);
  const all = nb.reduce((a, x) => a + x.n, 0);
  return { n: all, u: nb.reduce((a, x) => a + x.util * x.n, 0) / all, assumed: false, cur, grp, avg: Object.fromEntries(CAT_IDS.map((c) => [c, seats[c] / Math.max(1, grp[c])])) as Record<Cat, number> };
});
/** מה נדרש להרחבה, לפי הצריכה שנמדדה בנתונים האלה */
export function scale(w: World, o: { people: number; ratio: number; util: number; hire: number }) {
  const { n, u, cur, grp, avg, assumed } = usage(w);
  const f = (o.people / n) * (o.util / Math.max(0.01, u));
  const comps = Math.ceil(o.people / o.ratio);
  const cats = CAT_IDS.filter((c) => c !== "prevention_products").map((c) => ({ c, now: grp[c], need: Math.ceil((cur[c] * f) / (Math.max(1, avg[c]) * 0.85)), per: Math.round(avg[c]) }));
  return {
    util: u, comps, assumed, months: Math.ceil(comps / o.hire), cats, groups: cats.reduce((a, x) => a + x.need, 0),
    cost: { wallet: o.people * COST.wallet, used: o.people * COST.wallet * o.util, companion: o.people * COST.companion, community: o.people * COST.community, overhead: o.people * COST.overhead, total: o.people * COST.total },
  };
}
export { T };

/** מה השתנה אצל אנשים בין מדידת הכניסה למדידה האחרונה, ולמי עוד חסרה מדידה */
export const change = agg("change", (w: World) => {
  const all = w.people.filter((p) => p.joined <= w.day - 7);
  const due = all.filter((p) => p.meas[0] && w.day - p.meas[0].day >= MEASURE_EVERY);
  const two = all.filter((p) => p.meas.length > 1);
  const rate = (ps: typeof two, i: number, f: (d: number) => boolean) => (ps.length ? ps.filter((p) => f(p.meas[p.meas.length - 1]!.a[i]! - p.meas[0]!.a[i]!)).length / ps.length : 0);
  const often = (p: (typeof two)[number]) => came(p, p.meas[0]!.day, p.meas[p.meas.length - 1]!.day) / Math.max(1, (p.meas[p.meas.length - 1]!.day - p.meas[0]!.day) / 7);
  const hi = two.filter((p) => often(p) >= 2);
  const lo = two.filter((p) => often(p) < 2);
  const still = all.filter((p) => p.meas[0]?.a[2] === 0);
  const began = still.filter((p) => p.enr.reduce((a, e) => a + (tpl(svcOf(w, e.svc)).goals.includes("move") ? e.att.filter((x) => x[1] === "came").length : 0), 0) >= 4);
  return {
    people: all.length, t0: all.filter((p) => p.meas.length).length, due: due.length, two: two.length, hi: hi.length, lo: lo.length, still: still.length, began: began.length,
    rows: ASK.map((q, i) => ({ q, up: rate(two, i, (d) => d > 0), same: rate(two, i, (d) => d === 0), down: rate(two, i, (d) => d < 0), hi: rate(hi, i, (d) => d > 0), lo: rate(lo, i, (d) => d > 0) })),
  };
});
