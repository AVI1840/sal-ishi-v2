// מה שהאזרח מחפש, ומה שיש לו השבוע. כל התוצאות מגיעות מהדירוג, עם אותם חסמים.
import { capOf, sessions, svcOf, tpl } from "./core";
import { CATS } from "./data";
import { ranked, recommend, type Match } from "./match";
import type { Cat, Enrollment, Person, Service, Template, World } from "./types";
import { wd } from "./util";

export interface Filter {
  q?: string;
  cat?: Cat;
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

function filtered(w: World, all: Match[], f: Filter): Match[] {
  let xs = all.filter((m) => {
    const t = tpl(m.s);
    return (!f.cat || t.cat === f.cat)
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
  return xs.filter((m, i) => xs.findIndex((v) => v.s.tpl === m.s.tpl) === i);
}

/** חיפוש וסינון, בלי כפילות של סוג. כשאין תוצאה מוחזרת הצעה קרובה */
export function search(w: World, p: Person, f: Filter = {}): Found {
  const all = ranked(w, p);
  const xs: Found = filtered(w, all, f);
  if (xs.length || !all.length) return xs;
  // קודם מוותרים על הסינון הקטן, אחר כך על התחום, ובסוף על המילים
  const near = [{ q: f.q, cat: f.cat }, { q: f.q }, { cat: f.cat }].filter((g) => g.q || g.cat).map((g) => filtered(w, all, g)).find((y) => y.length);
  const out: Found = near ?? recommend(w, p, 3);
  out.close = true;
  return out;
}

export interface DayPlan {
  /** היום במערכת */
  d: number;
  /** off: המפגש של השבוע הזה לא מתקיים, או שנאמר שלא מגיעים */
  items: { e: Enrollment; s: Service; off: boolean }[];
  /** כמה סוגי פעילות אפשר להצטרף אליהם ביום הזה */
  open: number;
}
/** ראשון עד חמישי. בשישי ובשבת מוצג השבוע הבא */
export function week(w: World, p: Person): DayPlan[] {
  const sunday = w.day - wd(w.day) + (wd(w.day) >= 5 ? 7 : 0);
  const mine = p.enr.filter((e) => e.status === "active").map((e) => ({ e, s: svcOf(w, e.svc) })).filter((v) => tpl(v.s).kind !== "product");
  return [0, 1, 2, 3, 4].map((i) => {
    const d = sunday + i;
    const items = mine.filter((v) => v.s.days.includes(i)).map((v) => ({ ...v, off: !sessions(v.s, d, d + 1).length || v.e.att.some((a) => a[0] === d && (a[1] === "cancelled" || a[1] === "provider")) })).sort((a, b) => a.s.hour.localeCompare(b.s.hour));
    return { d, items, open: search(w, p, { day: i, open: true }).filter((m) => !m.block).length };
  });
}
