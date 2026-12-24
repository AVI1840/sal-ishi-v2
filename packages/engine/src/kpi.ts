// מדדי ההפעלה של התוכנית, מחושבים מהפעולות עצמן. לכל מדד: יעד, סף, ואם הוכרע או עוד פתוח.
import { FIRST_DAYS, FLOOR, CATS, SMALL } from "./data";
import { came, counts, everyone, live, svcOf, tpl, course } from "./core";
import { agg, byNb, change } from "./metrics";
import { routeRows, stageRows } from "./care";
import { breadth, rag } from "./policy";
import { flag } from "./triage";
import { CASE } from "./fit";
import type { Person, World } from "./types";
import { num, pct } from "./util";

export interface Kpi {
  id: string;
  name: string;
  now: string;
  target: string;
  /** null: אין יעד שהוכרע, ולכן אין צבע */
  ok: boolean | null;
  settled: boolean;
  about: string;
}
const ratio = (a: number, b: number) => (b >= SMALL ? a / b : null);
const show = (x: number | null) => (x === null ? "מעט נתונים" : pct(x));

/** גידול בפעילות והתמדה בה, ביחס להפחתת הליווי. הנוסחה היא הצעה */
export function independence(w: World, ps: Person[]) {
  let n = 0, up = 0;
  for (const p of ps) {
    if (w.day - p.joined < 112) continue;
    n++;
    const a0 = came(p, p.joined, p.joined + 56), a1 = came(p, w.day - 56, w.day);
    const c = p.calls ?? [];
    const c0 = c.filter((d) => d < p.joined + 56).length, c1 = c.filter((d) => d >= w.day - 56).length;
    if (a1 >= a0 && a1 >= 8 && c1 <= c0) up++;
  }
  return { n, up };
}
export const kpis = agg("kpis", (w: World): Kpi[] => {
  const o = w.rules.policy;
  const nb = byNb(w);
  const n = Math.max(1, nb.reduce((a, b) => a + b.n, 0));
  const avg = (f: (b: (typeof nb)[number]) => number) => nb.reduce((a, b) => a + f(b) * b.n, 0) / n;
  const util = avg((b) => b.util);
  const first = Math.round(avg((b) => b.first));
  const load = Math.max(0, ...nb.map((b) => b.load));
  const ps = w.people.filter((p) => p.joined <= w.day);
  // פעילויות בשבוע: ארבעת השבועות הראשונים מול ארבעת האחרונים, אצל מי שבתוכנית שלושה חודשים לפחות
  const old = ps.filter((p) => w.day - p.joined >= 90);
  const wk = (f: (p: Person) => number) => (old.length ? old.reduce((a, p) => a + f(p), 0) / old.length / 4 : 0);
  const a0 = wk((p) => came(p, p.joined, p.joined + 28)), a1 = wk((p) => came(p, w.day - 28, w.day));
  const b = breadth(w);
  const types = b.flatMap((x) => x.types);
  const enough = types.filter((t) => t.n >= FLOOR).length;
  const cats = b.flatMap((x) => x.cats);
  let rec = 0, did = 0;
  for (const p of ps) for (const e of p.enr) if (!e.moved && e.by === "companion" && course(p, e).start <= w.day - 14 && e.status !== "wait" && tpl(svcOf(w, e.svc)).kind !== "product") { rec++; if (course(p, e).att.some((a) => a[1] === "came")) did++; }
  for (const p of ps) rec += Object.values(p.dismissed).filter((x) => x.startsWith("אמר")).length;
  const gone = (w.ops.left ?? []).filter((x) => x.day >= w.day - 365).length;
  const staff = w.comps.length + gone;
  const stuck = ps.filter((p) => { const f = flag(w, p); return f && (f.r === "hospital" || f.r === "callback") && w.day - f.since > 7; }).length + (w.ops.cases ?? []).filter((x) => x.done === undefined && CASE[x.k].urgent && w.day - x.day > 7).length;
  const c = change(w);
  const ind = independence(w, ps);
  const r = ratio(did, rec), re = staff ? 1 - gone / staff : null;
  return [
    { id: "util", name: "מימוש הסל", now: pct(util), target: `${pct(w.rules.target)}, דגל אדום מתחת ל-${pct(w.rules.redFlag)}`, ok: util >= w.rules.target, settled: true, about: "נקודות שנוצלו מתוך 500, ב-30 ימים. בלי איכות חיים" },
    { id: "breadth", name: "שירותים בכל קטגוריה ברשות", now: `${cats.filter((x) => x.n >= FLOOR).length} מתוך ${cats.length}`, target: `לפחות ${FLOOR} בכל קטגוריה`, ok: cats.every((x) => x.n >= FLOOR), settled: true, about: cats.some((x) => x.n < FLOOR) ? `חסר: ${cats.filter((x) => x.n < FLOOR).map((x) => CATS[x.c].short).join(", ")}` : "חמש קטגוריות הליבה" },
    { id: "suppliers", name: "שלושה מפעילים לכל סוג שירות", now: `${enough} מתוך ${types.length}`, target: "כל סוגי השירות ברשות", ok: enough === types.length, settled: true, about: "כדי שלאדם תהיה בחירה, ושלא תיווצר תלות במפעיל אחד" },
    { id: "load", name: "אנשים למלווה", now: `עד ${num(load)}`, target: `70 עד ${w.rules.caseload}`, ok: load <= w.rules.caseload, settled: true, about: "הממוצע בשכונה העמוסה ביותר" },
    { id: "first", name: "ימים עד שירות ראשון", now: String(first), target: `עד ${FIRST_DAYS}`, ok: first <= FIRST_DAYS, settled: false, about: "חציון, מיום ההצטרפות" },
    { id: "act", name: "פעילויות בשבוע לאדם", now: a1.toFixed(1), target: `בחודש הראשון: ${a0.toFixed(1)}`, ok: null, settled: false, about: "מי שבתוכנית שלושה חודשים לפחות" },
    { id: "real", name: "המלצות של מלווה שמומשו", now: show(r), target: o.realize === null ? "עוד לא נקבע" : `לפחות ${pct(o.realize)}`, ok: r === null || o.realize === null ? null : r >= o.realize, settled: false, about: "הוצע, והאדם הגיע לפחות פעם אחת" },
    { id: "retain", name: "מלוות שנשארו בשנה", now: show(re), target: o.retain === null ? "עוד לא נקבע" : `לפחות ${pct(o.retain)}`, ok: re === null || o.retain === null ? null : re >= o.retain, settled: false, about: `${staff} מלוות ב-12 חודשים` },
    { id: "ind", name: "מדד עצמאות", now: show(ratio(ind.up, ind.n)), target: "ההגדרה עוד לא הוכרעה", ok: null, settled: false, about: "פעילים כמו בהתחלה או יותר, עם אותו ליווי או פחות" },
    { id: "safe", name: "אשפוז, בקשת עזרה או אירוע חריג בלי טיפול שבוע", now: stuck ? num(Math.max(stuck, 1)) : "0", target: "אפס", ok: stuck === 0, settled: false, about: "בטיחות. כל מקרה מגיע לרכז" },
    { id: "t0", name: "נמדדו בכניסה", now: pct(c.t0 / Math.max(1, c.people)), target: "כולם", ok: c.t0 / Math.max(1, c.people) >= 0.95, settled: true, about: "בלי מדידת כניסה אין תוצאה" },
  ];
});
export interface LevelRow {
  level: 1 | 2 | 3;
  n: number;
  util: number;
  /** שיחות של מלווה לאדם בחודש */
  calls: number;
  out: number | null;
  people: number | null;
  red: number;
  other: number;
}
/** כל רמה בנפרד. רמה 3 היא ניסוי, ולכן נמדדים גם עומס הליווי ומי צריך מסלול אחר */
export const levels = agg("levels", (w: World): LevelRow[] => {
  const on = new Set(live(w).map((n) => n.id));
  return ([1, 2, 3] as const).map((level) => {
    const ps = w.people.filter((p) => p.level === level && on.has(p.nb) && p.joined <= w.day - 30);
    const two = ps.filter((p) => p.meas.length > 1);
    const up = (i: number) => ratio(two.filter((p) => p.meas[p.meas.length - 1]!.a[i]! > p.meas[0]!.a[i]!).length, two.length);
    const pts = ps.reduce((a, p) => a + p.led.filter((l) => l[0] >= w.day - 30 && counts(l)).reduce((b, l) => b + l[1], 0), 0);
    const left = everyone(w).filter((p) => p.exit?.why === "level" && p.level === level).length;
    return {
      level, n: ps.length, util: ps.length ? pts / (ps.length * 500) : 0,
      calls: ps.length ? ps.reduce((a, p) => a + (p.calls ?? []).filter((d) => d >= w.day - 60).length, 0) / ps.length / 2 : 0,
      out: up(0), people: up(1), red: ps.length ? ps.filter((p) => rag(w, p) === "red").length / ps.length : 0,
      other: ps.length ? (ps.filter((p) => p.track?.k === "pause" || p.mobility === "home").length + left) / ps.length : 0,
    };
  });
});
export const breadthOf = agg("breadth", breadth);
export const routes = agg("routes", (w: World) => routeRows(w));
export const stages = agg("stages", stageRows);
