// מה שהאזרח מחפש, ומה שיש לו השבוע. כל התוצאות מגיעות מהדירוג, עם אותם חסמים.
import { capOf, sessions, svcOf, tpl } from "./core";
import { CATS } from "./data";
import { swaps } from "./fit";
import { pickTop, ranked, recommend, type Match } from "./match";
import type { Cat, Enrollment, GoalId, Person, Service, Template, World } from "./types";
import { wd } from "./util";

export interface Filter {
  q?: string;
  cat?: Cat;
  /** מה שחשוב לאדם */
  goal?: GoalId;
  /** יום בשבוע: 0 ראשון עד 4 חמישי */
  day?: number;
  /** קרוב לבית */
  near?: boolean;
  /** בלי לצאת מהבית */
  home?: boolean;
  /** בבוקר */
  am?: boolean;
  /** יש מקום עכשיו */
  open?: boolean;
}
/** close: לא נמצא בדיוק מה שביקשו, וזו הצעה קרובה */
export type Found = Match[] & { close?: boolean };
/** דקות הליכה שנחשבות קרוב לבית */
export const NEAR = 7;

/** מציון כזה ומעלה נאמר שזה מתאים במיוחד */
export const STRONG = 0.7;
/** כמה אנשים עוד נכנסים. רק בקבוצה */
export const seats = (s: Service) => (["group", "small"].includes(tpl(s).kind) ? Math.max(0, capOf(s) - s.taken) : null);
/** מה אפשר לעשות עם ההצעה: להצטרף, להחליף משהו שבסל, להזמין, לחכות בתור, או שאי אפשר */
export type Act = "join" | "swap" | "order" | "wait" | "no";
const ORDER: Act[] = ["join", "swap", "order", "wait", "no"];
export function action(w: World, p: Person, m: Match): Act {
  if (!m.block) return tpl(m.s).kind === "product" ? "order" : "join";
  return swaps(w, p, m.s).length ? "swap" : m.block.code === "full" ? "wait" : "no";
}
/** קודם מה שאפשר להתחיל, אחר כך במקום משהו שבסל, מוצרים, תור, ובסוף מה שלא אפשרי */
const startable = (w: World, p: Person, xs: Match[]) => xs.map((m) => ({ m, k: ORDER.indexOf(action(w, p, m)) })).sort((a, b) => a.k - b.k).map((v) => v.m);

/** מילים שאנשים משתמשים בהן, מעבר לשם השירות */
const WORDS: Record<string, string> = {
  club: "חברים לפגוש אנשים קפה שיחה חברה",
  games: "לשחק משחקים שחמט חברים שש-בש",
  choir: "לשיר שירה מוזיקה מקהלה זמרה",
  art: "ציור לצייר ליצור אומנות אמנות קרמיקה",
  gym: "התעמלות כושר תנועה לזוז ספורט",
  chair: "התעמלות כושר תנועה לזוז ליפול כיסא ישיבה",
  balance: "ליפול נפילה יציבות שיווי משקל פיזיותרפיה",
  walk: "ללכת הליכה טיול בחוץ פארק חברים",
  memory: "זיכרון לזכור לחשוב ראש",
  talkgrp: "לדבר לבד בדידות להקשיב שיח",
  talk: "לדבר להקשיב לבד בדידות מטפלת",
  give: "לעזור להתנדב התנדבות לתרום",
  phone1: "טלפון סמארטפון נכדים וידאו תמונות ללמוד משפחה",
  phoneg: "טלפון סמארטפון נכדים ללמוד וואטסאפ",
  support: "טלפון מחשב עזרה תקלה מכשיר",
  bars: "ליפול נפילה אמבטיה מקלחת בטיחות",
  watch: "ליפול חירום מצוקה בטיחות",
  aids: "לראות לשמוע ראייה שמיעה משקפיים",
  meal: "אוכל ארוחה",
  cafe: "קפה בילוי שובר",
  groom: "תספורת טיפוח מניקור",
  flowers: "פרחים זר הולדת",
};
/** מילים שלא אומרות מה מחפשים */
const SKIP = new Set(["אני", "רוצה", "עם", "את", "של", "על", "לי", "משהו", "או", "גם"]);
const PREFIX = "והבלמשכ";

const split = (s: string) => s.toLowerCase().split(/[\s,.!?;:"'׳״()]+/).filter(Boolean);
/** המילה, ובלי אות שימוש אחת או שתיים */
function forms(t: string): string[] {
  const out = [t];
  for (let i = 0; i < 2 && PREFIX.includes(t[i]!) && t.length - i - 1 >= 3; i++) out.push(t.slice(i + 1));
  return out;
}
const index = (t: Template) => split(`${t.name} ${t.short} ${CATS[t.cat].name} ${CATS[t.cat].short} ${WORDS[t.key] ?? ""}`).flatMap(forms);
/** תחילת מילה. אחרי שהורדה אות שימוש נדרשות ארבע אותיות, כדי ש"לשיר" לא ימצא "שירות" */
const starts = (t: string, words: string[]) => forms(t).some((f) => words.includes(f) || (f.length >= (f === t ? 3 : 4) && words.some((w) => w.startsWith(f))));
/** אות אחת חסרה, מיותרת, מוחלפת, או שתיים שהתחלפו */
function one(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y);
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
}
const typo = (t: string, words: string[]) => forms(t).some((f) => f.length >= 4 && words.some((w) => w.length >= 4 && one(f, w)));

/** הסינון והמילים מתוך רשימה נתונה */
export function among(w: World, p: Person, all: Match[], f: Filter): Match[] {
  let xs = all.filter((m) => {
    const t = tpl(m.s);
    return (!f.cat || t.cat === f.cat)
      && (!f.goal || t.goals.includes(f.goal))
      && (f.day === undefined || m.s.days.includes(f.day))
      && (!f.near || m.s.walk <= NEAR)
      && (!f.home || (!m.s.walk && ["home", "remote", "product"].includes(t.kind)))
      && (!f.am || (!!m.s.hour && m.s.hour < "12:00"))
      && (!f.open || (m.s.taken < capOf(m.s) && m.block?.code !== "full"));
  });
  const words = new Map(all.map((m) => [m.s.tpl, index(tpl(m.s))]));
  for (const t of split(f.q ?? "").filter((t) => !SKIP.has(t))) {
    // טעות הקלדה נבדקת רק כשאין בשום מקום מילה שמתחילה כך
    const test = [...words.values()].some((ws) => starts(t, ws)) ? starts : typo;
    xs = xs.filter((m) => test(t, words.get(m.s.tpl)!));
  }
  // כשיש כמה קבוצות מאותו סוג נשארת זו שאפשר להתחיל בה, ולא בהכרח זו שהציון שלה הגבוה
  const sorted = startable(w, p, xs);
  return sorted.filter((m, i) => sorted.findIndex((v) => v.s.tpl === m.s.tpl) === i);
}

/** חיפוש וסינון, בלי כפילות של סוג. כשאין תוצאה מוחזרת הצעה קרובה */
export function search(w: World, p: Person, f: Filter = {}): Found {
  const all = ranked(w, p);
  const xs: Found = among(w, p, all, f);
  if (xs.length || !all.length) return xs;
  // קודם מוותרים על הסינון הקטן, אחר כך על התחום, ובסוף על המילים
  const near = [{ q: f.q, cat: f.cat }, { q: f.q }, { cat: f.cat }].filter((g) => g.q || g.cat).map((g) => among(w, p, all, g)).find((y) => y.length);
  const out: Found = near ?? pickTop(all, 3);
  out.close = true;
  return out;
}

export interface DayPlan {
  /** היום במערכת */
  d: number;
  /** היום כבר עבר: מוצג מה קרה, ואין מה לעשות */
  past: boolean;
  /** off: המפגש לא מתקיים, או שנאמר שלא מגיעים. result: מה נרשם ביום שעבר, או היום */
  items: { e: Enrollment; s: Service; off: boolean; result?: "came" | "missed" | "cancelled" | "unknown" }[];
  /** כמה סוגי פעילות אפשר להצטרף אליהם ביום הזה */
  open: number;
}
/** כמה ימי עבודה צריכים להישאר, כולל היום, כדי להציג את השבוע מיום ראשון */
const LEFT = 3;
/** חמישה ימי עבודה: ראשון עד חמישי, וכשנשאר מעט מהשבוע, מהיום וקדימה */
export function week(w: World, p: Person): DayPlan[] {
  const today = wd(w.day);
  const days: number[] = [];
  for (let d = today <= 5 - LEFT ? w.day - today : w.day; days.length < 5; d++) if (wd(d) < 5) days.push(d);
  const mine = p.enr.map((e) => ({ e, s: svcOf(w, e.svc) })).filter((v) => tpl(v.s).kind !== "product");
  return days.map((d) => {
    const i = wd(d);
    const past = d < w.day;
    const items = mine.flatMap((v) => {
      const at = v.e.att.find((a) => a[0] === d)?.[1];
      // מה שנרשם נשאר גם אם ההשתתפות הסתיימה מאז
      if (!at && !(v.e.status === "active" && v.e.start <= d && v.s.days.includes(i))) return [];
      const gone = at === "cancelled" || at === "provider";
      const off = gone || (!past && !sessions(v.s, d, d + 1).length);
      const result = at ? (gone ? "cancelled" as const : at) : past ? (sessions(v.s, d, d + 1).length ? "unknown" as const : "cancelled" as const) : undefined;
      return [{ ...v, off, ...(result ? { result } : {}) }];
    }).sort((a, b) => a.s.hour.localeCompare(b.s.hour));
    return { d, past, items, open: past ? 0 : search(w, p, { day: i, open: true }).filter((m) => !m.block).length };
  });
}
export interface Market {
  /** נבחרו בשבילך */
  picks: Match[];
  /** שורה לכל תחום: כמה יש בו בסך הכול, וכמה ראשונים להצגה */
  rows: { cat: Cat; n: number; list: Match[] }[];
}
export const ROW = 4;
export function market(w: World, p: Person): Market {
  const picks = recommend(w, p, 3);
  const picked = new Set(picks.map((m) => m.s.tpl));
  const all = search(w, p);
  const rows = (Object.keys(CATS) as Cat[]).map((cat) => {
    const xs = all.filter((m) => tpl(m.s).cat === cat);
    return { cat, n: xs.length, list: xs.filter((m) => !picked.has(m.s.tpl)).slice(0, ROW) };
  }).filter((r) => r.n);
  return { picks, rows };
}
