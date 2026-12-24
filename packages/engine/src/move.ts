// שינוי שעה, מקום, מחיר או מפעיל של קבוצה מתאריך. הקבוצה הישנה נשארת עם ההיסטוריה שלה,
// ומהתאריך ממשיכה קבוצה חדשה. כך מפגשים, מחירים ותשלומים מלפני התאריך לא משתנים.
import { session } from "./attendance";
import { active, clash, priceOf, svcOf, tpl } from "./core";
import { provOf, ready } from "./ops";
import type { Action, Person, Service, World } from "./types";
import { dm } from "./util";

export type Move = Extract<Action, { t: "svcmove" }>;
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
/** עד כמה קדימה אפשר לקבוע שינוי */
const AHEAD = 180;
export const MOVED = "הקבוצה השתנתה";

export function moveBlock(w: World, a: Move): string | null {
  const s = w.services.find((x) => x.id === a.id);
  if (!s) return "הנתון לא נמצא. לרענן ולנסות שוב";
  if (s.next) return "כבר קבוע שינוי לקבוצה הזאת";
  if (s.status) return "הקבוצה לא פעילה";
  if (!s.hour || tpl(s).kind === "product") return "זה מוצר בלי שעה קבועה, ואין לו שינוי מתאריך";
  if (a.from < w.day) return "אי אפשר לשנות מתאריך שעבר";
  if (a.from > w.day + AHEAD) return "התאריך רחוק מדי. אפשר עד חצי שנה קדימה";
  if (!HOUR.test(a.hour)) return "השעה לא תקינה";
  const p = provOf(w, a.provider);
  if (!p) return "המפעיל לא נמצא";
  if (a.provider !== s.provider && !ready(w, p)) return "למפעיל חסרים מסמכים בתוקף";
  if (a.hour === s.hour && a.place === s.place && a.provider === s.provider && (a.price ?? priceOf(s)) === priceOf(s)) return "אין שינוי מול מה שכבר רשום";
  return a.from === w.day && session(w, s.id, w.day) ? "המפגש של היום כבר דווח. לבחור תאריך מאוחר יותר" : null;
}

const inGroup = (p: Person, id: string) => p.enr.some((e) => e.svc === id && e.status === "active");

/** להצגה לפני האישור: כמה נרשמים יעברו, ולמי יש פעילות אחרת באותה שעה */
export function changePreview(w: World, id: string, hour: string): { enrolled: number; clash: Person[] } {
  const s = svcOf(w, id);
  const people = w.people.filter((p) => inGroup(p, id));
  const moved: Service = { ...s, hour };
  return { enrolled: people.length, clash: hour === s.hour ? [] : people.filter((p) => clash(w, p, moved, active(p).find((e) => e.svc === id)?.id)) };
}

/** מה משתנה, במילים */
const diff = (s: Service, a: Move) =>
  [a.hour !== s.hour && `שעה ${a.hour}`, a.place !== s.place && `מקום: ${a.place}`, (a.price ?? priceOf(s)) !== priceOf(s) && "מחיר", a.provider !== s.provider && `מפעיל: ${a.provider}`].filter(Boolean).join(", ");

export function applyMove(w: World, a: Move): string {
  const s = svcOf(w, a.id);
  const what = diff(s, a);
  const name = tpl(s).name;
  const id = `${s.nb}-s${++w.seq}m`;
  const price = a.price ?? s.price;
  w.services.push({ ...s, id, hour: a.hour, place: a.place, provider: a.provider, ...(price !== undefined ? { price } : {}), opened: a.from, taken: 0, prev: s.id, off: s.off?.filter((d) => d >= a.from) });
  Object.assign(s, { until: a.from, next: id });
  for (const p of w.people) if (inGroup(p, s.id)) w.log.push({ day: w.day, role: "ops", who: "ניהול", pid: p.id, kind: "event", text: `${name} משתנה מ-${dm(a.from)}: ${what}` });
  if (a.from <= w.day) switchOver(w, s);
  return `${name} משתנה מ-${dm(a.from)}: ${what}`;
}

/** ביום השינוי הנרשמים, הממתינים וההצעות עוברים לקבוצה החדשה */
export function switchOver(w: World, s: Service) {
  const next = svcOf(w, s.next!);
  const from = s.until!;
  for (const p of w.people)
    for (const e of p.enr.filter((x) => x.svc === s.id && x.status !== "ended")) {
      if (e.status !== "active" || e.start >= from) {
        e.svc = next.id;
      } else {
        const later = e.att.filter((x) => x[0] >= from);
        p.enr.push({ ...e, id: `${e.id[0]}${++w.seq}`, svc: next.id, start: from, att: later, fb: undefined, was: e.id });
        Object.assign(e, { status: "ended", end: from - 1, why: MOVED, moved: true, att: e.att.filter((x) => x[0] < from) });
      }
      if (p.enr.some((x) => x.svc === next.id && x.status === "active" && (x === e || x.was === e.id))) next.taken++;
    }
  Object.assign(s, { taken: 0, status: "closed", stopped: from });
}
