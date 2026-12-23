// ליווי לאורך זמן: רמת הליווי וההיסטוריה שלה, שלב ההתפתחות, מסלול הניסוי וזמן הליווי.
// שלב ורמת ליווי נפרדים בכוונה: השלב מתאר את האדם, והוא לא קובע כמה מלווים אותו.
import { SMALL } from "./data";
import { active, came, counts, hits, live, svcOf, trailing, util30 } from "./core";
import type { CareK, ContactK, Person, RouteId, StageN, World } from "./types";
import { hash, sum } from "./util";

export const CARE: Record<CareK, { name: string; about: string }> = {
  full: { name: "ליווי מלא", about: "קשר שוטף ומענה לכל סימן" },
  light: { name: "ליווי מצומצם", about: "שיחה תקופתית ומענה להתרעות" },
  pause: { name: "השהיה", about: "לבקשת האדם, עם חזרה בכל רגע" },
};
export const ROUTE: Record<RouteId, { name: string; about: string }> = {
  full: { name: "ליווי מלא לאורך כל הדרך", about: "אותה רמת ליווי עד סוף הניסוי" },
  step: { name: "ליווי מלא, ואז מצומצם", about: "אחרי תקופת הליווי המלא עוברים לשיחה תקופתית ולמענה להתרעות" },
};
export const STAGE: Record<StageN, { name: string; about: string }> = {
  1: { name: "מכירים", about: "קשר ראשון עם המלווה ועם מה שיש בשכונה" },
  2: { name: "מתנסים", about: "הגיעו כמה פעמים, ועוד אין שגרה" },
  3: { name: "קבועים", about: "מגיעים כל שבוע וחוזרים לאותו מקום" },
  4: { name: "עצמאיים", about: "שגרה יציבה לאורך זמן, בלי קושי פתוח שמפריע להגיע" },
};
export const CONTACT: Record<ContactK, string> = { call: "שיחה", visit: "ביקור", meet: "יחד בפעילות", coord: "תיאום" };
export const MINUTES = [5, 10, 20, 30, 45, 60];

export const careNow = (p: Person): CareK => p.track?.k ?? "full";
/** הדרך היחידה לשנות רמת ליווי. כל שינוי, וגם החלטה להישאר, נשארים בהיסטוריה */
export function setCare(w: World, p: Person, k: CareK, why: string, by: string, until?: number) {
  if (k === "full") p.track = undefined;
  else if (p.track?.k !== k || until !== undefined) p.track = { k, from: w.day, ...(until !== undefined ? { until } : {}) };
  (p.care ??= []).push({ day: w.day, k, why, by });
}
export interface Span {
  k: CareK;
  from: number;
  to: number;
}
/** כולם מתחילים בליווי מלא. מכאן נבנות התקופות */
export function spans(w: World, p: Person): Span[] {
  const out: Span[] = [{ k: "full", from: p.joined, to: w.day }];
  for (const c of p.care ?? []) {
    const l = out[out.length - 1]!;
    if (l.k === c.k) continue;
    l.to = c.day;
    out.push({ k: c.k, from: c.day, to: w.day });
  }
  return out;
}
export const careAt = (p: Person, day: number): CareK => (p.care ?? []).filter((c) => c.day <= day).at(-1)?.k ?? "full";

/** מתחת לשימוש הזה חוזרים לליווי מלא. אם לא נקבע סף נפרד: הדגל האדום של התוכנית */
export const backAt = (w: World) => w.rules.policy.backUse ?? w.rules.redFlag;
export const slipping = (w: World, p: Person) => p.track?.k === "light" && p.hospital === undefined && util30(w, p) < backAt(w);

/** שיוך למסלול הניסוי נקבע לפי מזהה, פעם אחת, בשיחת ההיכרות. אף אחד לא בוחר אותו, כדי שההשוואה תהיה הוגנת */
export function assignRoute(w: World, p: Person) {
  const share = w.rules.policy.stepShare;
  if (share === null || p.route) return;
  p.route = { id: hash("route", p.ext ?? p.id) < share ? "step" : "full", day: w.day };
}
const lastCare = (p: Person) => p.care?.at(-1)?.day ?? -1e9;
/** במסלול המדורג: הגיע הזמן להחליט על מעבר. אחרי החלטה להישאר שואלים שוב כעבור רבעון */
export const stepDue = (w: World, p: Person) => p.route?.id === "step" && !p.track && w.day - p.joined >= w.rules.policy.lightAfter && w.day - lastCare(p) >= 90;

export const stageOf = (p: Person) => p.stages?.at(-1);
/** הצעה לשלב לפי הגעות בלבד. המלווה מאשרת או משנה */
export function suggestStage(w: World, p: Person): { n: StageN; why: string[] } {
  const { stageReg, stageWeeks } = w.rules.policy;
  const total = came(p, p.joined, w.day + 1);
  if (total < 2) return { n: 1, why: [total ? "הגעה אחת עד היום" : "עוד לא הייתה הגעה"] };
  const month = came(p, w.day - 28, w.day + 1) / 4;
  const wk = `${month.toFixed(1)} הגעות בשבוע, בחודש האחרון`;
  const back = p.enr.some((e) => e.att.filter((a) => a[1] === "came" && a[0] >= w.day - 56).length >= 4);
  if (month < stageReg || !back) return { n: 2, why: [wk, back ? "פחות מהקצב של שגרה" : "עוד אין מקום קבוע שחוזרים אליו"] };
  const steady = Array.from({ length: stageWeeks }, (_, i) => came(p, w.day - 7 * (i + 1), w.day - 7 * i)).filter((n) => n > 0).length;
  const stuck = active(p).some((e) => trailing(e) >= 2 || hits(p, svcOf(w, e.svc), e).length > 0);
  if (w.day - p.joined < stageWeeks * 7 || steady < stageWeeks * 0.8 || stuck) return { n: 3, why: [wk, stuck ? "יש קושי פתוח שפוגש את הפעילות" : `פעילות ב-${steady} מתוך ${stageWeeks} השבועות האחרונים`] };
  return { n: 4, why: [wk, `פעילות ב-${steady} מתוך ${stageWeeks} השבועות האחרונים`, "אין קושי פתוח שמפריע להגיע"] };
}
export type Trend = "up" | "same" | "down" | null;
export const trendOf = (p: Person): Trend => {
  const [a, b] = (p.stages ?? []).slice(-2);
  return !a || !b ? null : b.n > a.n ? "up" : b.n < a.n ? "down" : "same";
};
/** ההגעות היום מתאימות לשלב נמוך מזה שאושר */
export const regress = (w: World, p: Person) => {
  const s = stageOf(p);
  return !!s && s.n >= 2 && w.day - s.day >= 21 && p.hospital === undefined && !(p.track?.k === "pause") && suggestStage(w, p).n < s.n;
};
/** מתי מגיע מועד העדכון. null: התדירות עוד לא נקבעה */
export const stageDue = (w: World, p: Person): number | null => (w.rules.policy.stageEvery === null ? null : stageOf(p) ? stageOf(p)!.day + w.rules.policy.stageEvery : p.joined + 30);

export const minutes = (p: Person, from: number, to: number) => sum((p.work ?? []).filter((x) => x[0] >= from && x[0] < to), (x) => x[2]);
/** ימי קשר בתקופה, ובכמה מהם נרשם זמן. כך יודעים אם אפשר לסמוך על הדקות */
export function logged(p: Person, from: number, to: number) {
  const days = new Set([...(p.calls ?? []), ...(p.work ?? []).map((x) => x[0])].filter((d) => d >= from && d < to));
  const got = new Set((p.work ?? []).map((x) => x[0]));
  return { days: days.size, got: [...days].filter((d) => got.has(d)).length };
}

export interface RouteRow {
  id: RouteId | "none";
  n: number;
  /** דקות ליווי לאדם ב-30 ימים. null: מעט אנשים */
  min: number | null;
  /** בכמה מימי הקשר נרשם זמן */
  cover: number | null;
  util: number | null;
  light: number | null;
  back: number | null;
}
const some = (n: number, x: number) => (n < SMALL ? null : x);
/** כמה, כש-1 עד 4 אנשים מוסתרים */
const few = (n: number, x: number) => (n < SMALL || (x > 0 && x < SMALL) ? null : x);
/** השוואה בין המסלולים. אין כאן פילוח לפי מלווה */
export function routeRows(w: World, nb?: string, from = w.day - 30, to = w.day + 1): RouteRow[] {
  const on = new Set(live(w).map((n) => n.id));
  const all = w.people.filter((p) => on.has(p.nb) && (!nb || p.nb === nb) && p.joined <= from && p.track?.k !== "pause");
  return (["full", "step", "none"] as const).flatMap((id): RouteRow[] => {
    const ps = all.filter((p) => (p.route?.id ?? "none") === id);
    if (!ps.length) return [];
    const c = ps.map((p) => logged(p, from, to));
    const days = sum(c, (x) => x.days);
    const pts = sum(ps, (p) => sum(p.led.filter((l) => l[0] >= from && l[0] < to && counts(l)), (l) => l[1]));
    return [{
      id, n: ps.length < SMALL ? 0 : ps.length, min: some(ps.length, (sum(ps, (p) => minutes(p, from, to)) / ps.length / (to - from)) * 30), cover: days ? some(ps.length, sum(c, (x) => x.got) / days) : null,
      util: some(ps.length, pts / (ps.length * 500 * ((to - from) / 30))), light: few(ps.length, ps.filter((p) => p.track?.k === "light").length), back: few(ps.length, ps.filter((p) => (p.care ?? []).some((x, i, a) => x.k === "full" && a[i - 1]?.k === "light")).length),
    }];
  });
}
export interface StageRow {
  nb: string;
  name: string;
  n: number;
  /** כמה בכל שלב. null: פחות מהסף להצגה */
  by: (number | null)[];
  none: number | null;
  down: number | null;
  late: number | null;
  lead: number | null;
}
/** שלבים לפי שכונה. בלי פילוח לפי מלווה, כדי שהסימון יישאר כלי עבודה ולא ציון */
export function stageRows(w: World): StageRow[] {
  return live(w).map((nb) => {
    const ps = w.people.filter((p) => p.nb === nb.id && p.joined <= w.day - 30);
    const k = (f: (p: Person) => boolean) => few(ps.length, ps.filter(f).length);
    return {
      nb: nb.id, name: nb.name, n: ps.length < SMALL ? 0 : ps.length, by: ([1, 2, 3, 4] as const).map((n) => k((p) => stageOf(p)?.n === n)), none: k((p) => !stageOf(p)),
      down: k((p) => regress(w, p)), late: w.rules.policy.stageEvery === null ? null : k((p) => stageDue(w, p)! + 14 < w.day), lead: k((p) => !!stageOf(p)?.lead),
    };
  });
}
