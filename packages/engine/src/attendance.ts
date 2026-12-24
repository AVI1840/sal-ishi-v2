// נוכחות: רשומה אחת לכל מפגש. כמה היו בחדר, מי מהרשומים הגיע, כמה אורחים, מי דיווח וכל תיקון.
// כסף לא נמחק: תיקון מוסיף תנועה נגדית.
import { everyone, full, ptsOf, recorded, say, slot, svcOf, tpl } from "./core";
import { charge, help } from "./money";
import type { AttKind, Enrollment, Person, Service, Session, World } from "./types";
import { wd } from "./util";

export const sesKey = (svc: string, day: number) => `${svc}|${day}`;

/** המפגש היה בלוח ולא בוטל. קבוצה שהוקפאה או נסגרה: רק ימים שלפני כן */
export const happened = (s: Service, d: number) =>
  !!s.hour && s.status !== "draft" && d >= s.opened && d < (s.until ?? Infinity) && s.days.includes(wd(d)) && !s.off?.includes(d) && (!s.status || (s.stopped !== undefined && d < s.stopped));

/** האדם היה רשום לקבוצה באותו יום, גם אם עזב אחר כך */
export const enrolled = (e: Enrollment, d: number) =>
  e.start <= d && !e.never && (e.status === "active" || (e.status === "ended" && e.end !== undefined && e.end >= d && e.why !== "נמצא מקום"));

/** לפי המלווה, האדם לא מגיע ביום הזה */
export const away = (p: Person, d: number) => (p.hospital !== undefined && d >= p.hospital) || !!p.stays?.some(([from, to]) => from <= d && d < to);

export interface Member { p: Person; e: Enrollment }
/** מי רשום למפגש */
export function rosterOn(w: World, svc: string, d: number): Member[] {
  const out: Member[] = [];
  for (const p of everyone(w)) for (const e of p.enr) if (e.svc === svc && enrolled(e, d)) out.push({ p, e });
  return out;
}

const at = (e: Enrollment, d: number) => e.att.find((a) => a[0] === d)?.[1];
function setAt(e: Enrollment, d: number, k: AttKind) {
  const i = e.att.findIndex((a) => a[0] === d);
  if (i >= 0) e.att[i] = [d, k];
  else { e.att.push([d, k]); e.att.sort((x, y) => x[0] - y[0]); }
}
const sorted = <T extends [number, ...unknown[]]>(xs: T[]) => xs.sort((x, y) => x[0] - y[0]);

/** הרשומה של מפגש. למפגש שנרשם לפני שהיו רשומות, היא נגזרת מהנוכחות ומהחיובים. לא משנה כלום */
export function session(w: World, svc: string, d: number): Session | undefined {
  const kept = w.ops.ses?.[sesKey(svc, d)];
  if (kept) return kept;
  const s = svcOf(w, svc);
  const came: string[] = [];
  const charged: Session["charged"] = {};
  let any = false;
  for (const p of everyone(w)) for (const e of p.enr) {
    if (e.svc !== svc) continue;
    const k = at(e, d);
    if (k !== "came" && k !== "missed") continue;
    any = true;
    if (k !== "came") continue;
    came.push(e.id);
    const net = (xs: [number, number, string][] | undefined) => Math.max(0, (xs ?? []).reduce((a, l) => (l[0] === d && l[2] === e.id ? a + l[1] : a), 0));
    charged[e.id] = [Math.min(ptsOf(s), net(p.led)), net(p.sub)];
  }
  return any ? { svc, day: d, n: came.length, came, guests: 0, rev: 0, by: "", at: d, price: ptsOf(s), charged, log: [] } : undefined;
}

export interface Count { n: number; came: string[]; guests: number }

/** מה לא בסדר בספירה ובשמות. null: אפשר לרשום */
export function countBlock(w: World, s: Service, d: number, x: Count, known: string[] = []): string | null {
  if (new Set(x.came).size !== x.came.length) return "אותו שם סומן פעמיים";
  const roster = new Map(rosterOn(w, s.id, d).map((m) => [m.e.id, m]));
  const all = everyone(w);
  for (const eid of x.came) {
    const m = roster.get(eid);
    if (!m) {
      // מי שכבר רשום כמי שהגיע נשאר, גם אם ההרשמה נסגרה מאז
      if (known.includes(eid)) continue;
      return "מי שסומן לא רשום לקבוצה";
    }
    const { p } = m;
    const name = p.first ? full(p) : "אדם ברשימה";
    if (away(p, d)) return `${name} ${say(p, "לא מגיע", "לא מגיעה")} ביום הזה, לפי המלווה`;
    if (at(m.e, d) === "cancelled") return `${name} ${say(p, "הודיע מראש שלא יגיע. אם הגיע", "הודיעה מראש שלא תגיע. אם הגיעה")}, להוסיף כאורח`;
    const other = all.find((q) => q.id === p.id)!.enr.find((e) => e.svc !== s.id && at(e, d) === "came" && Math.abs(slot(svcOf(w, e.svc)) - slot(s)) < 1.25);
    if (other) {
      const o = svcOf(w, other.svc);
      return `${name} ${say(p, "כבר סומן", "כבר סומנה")} בקבוצה אחרת באותו זמן: ${tpl(o).short} ב-${o.hour}`;
    }
  }
  if (x.came.length + x.guests !== x.n) return `בחדר ${x.n}, סומנו ${x.came.length}${x.guests ? ` ועוד ${x.guests} אורחים` : ""}. צריך להתאים`;
  return null;
}

export const sameCount = (r: Session, x: Count) => r.n === x.n && r.guests === x.guests && r.came.length === x.came.length && x.came.every((e) => r.came.includes(e));

/** מסמן הגעה ומחייב. מחזיר כמה ירד מהאדם וכמה מתקציב הקהילה */
export function attend(w: World, p: Person, e: Enrollment, d: number, price: number): [number, number] {
  setAt(e, d, "came");
  const s = svcOf(w, e.svc);
  const pts = charge(w, p, d, price, e.id);
  const sub = help(p, s, d, e.id);
  sorted(p.led);
  if (p.sub) sorted(p.sub);
  return [pts, sub];
}

/** רישום ראשון של מפגש */
export function record(w: World, svc: string, d: number, x: Count, by: string, why?: string): Session {
  const s = svcOf(w, svc);
  const r: Session = { svc, day: d, n: x.n, came: [...x.came], guests: x.guests, rev: 1, by, at: w.day, price: ptsOf(s), charged: {}, log: [] };
  for (const { p, e } of rosterOn(w, svc, d)) {
    if (x.came.includes(e.id)) r.charged[e.id] = attend(w, p, e, d, r.price);
    // מי שלא סומן ועדיין רשום: לא הגיע. מי שאושפז או הודיע מראש, לא נרשם כאן
    else if (e.status === "active" && !away(p, d) && !recorded(e, d)) setAt(e, d, "missed");
  }
  r.log.push({ rev: 1, by, at: w.day, n: x.n, came: x.came.length, guests: x.guests, ...(why ? { why } : {}) });
  (w.ops.ses ??= {})[sesKey(svc, d)] = r;
  return r;
}

/** תיקון: מחזיר את החיוב ממי שלא הגיע, ומחייב את מי שנוסף */
export function correct(w: World, svc: string, d: number, x: Count, by: string, why: string): Session {
  const r = session(w, svc, d)!;
  const members = new Map<string, Member>();
  for (const p of everyone(w)) for (const e of p.enr) if (e.svc === svc) members.set(e.id, { p, e });
  for (const eid of r.came) {
    if (x.came.includes(eid)) continue;
    const m = members.get(eid);
    if (!m) continue;
    const [pts, sub] = r.charged[eid] ?? [0, 0];
    if (pts) sorted((m.p.led.push([d, -pts, eid]), m.p.led));
    if (sub) sorted(((m.p.sub ??= []).push([d, -sub, eid]), m.p.sub));
    delete r.charged[eid];
    setAt(m.e, d, "missed");
  }
  for (const eid of x.came) {
    const m = members.get(eid);
    if (m && !r.came.includes(eid)) r.charged[eid] = attend(w, m.p, m.e, d, r.price);
  }
  r.n = x.n;
  r.came = [...x.came];
  r.guests = x.guests;
  r.rev++;
  r.log.push({ rev: r.rev, by, at: w.day, n: x.n, came: x.came.length, guests: x.guests, why });
  (w.ops.ses ??= {})[sesKey(svc, d)] = r;
  return r;
}


/** כך מסומנת ההרשמה של מי שהגיעו כאורחים: יום אחד, וסגורה */
const GUEST = "הגיעו כאורח";
const busyAt = (w: World, p: Person, s: Service, d: number) =>
  p.enr.find((e) => e.svc !== s.id && at(e, d) === "came" && Math.abs(slot(svcOf(w, e.svc)) - slot(s)) < 1.25);

/** למה אי אפשר לשייך את האדם כאורח במפגש. null כשאפשר */
export function guestBlock(w: World, s: Service, d: number, p: Person | undefined): string | null {
  const r = session(w, s.id, d);
  if (!r) return "המפגש עוד לא דווח";
  if (!r.guests) return "אין במפגש אורח שעוד לא שויך";
  if (!p || p.nb !== s.nb) return "אפשר לשייך רק מי שגרים בשכונה של המפגש";
  if (away(p, d)) return `${full(p)} ${say(p, "לא מגיע", "לא מגיעה")} ביום הזה, לפי המלווה`;
  if (p.enr.some((e) => e.svc === s.id && at(e, d) === "came")) return `${full(p)} ${say(p, "כבר רשום", "כבר רשומה")} במפגש`;
  const other = busyAt(w, p, s, d);
  if (other) {
    const o = svcOf(w, other.svc);
    return `${full(p)} ${say(p, "כבר סומן", "כבר סומנה")} בקבוצה אחרת באותו זמן: ${tpl(o).short} ב-${o.hour}`;
  }
  return null;
}

export function guest(w: World, svc: string, d: number, p: Person, by: string): void {
  const r = session(w, svc, d)!;
  // מי שרשומים לקבוצה (למשל הודיעו שלא יגיעו ובכל זאת הגיעו) מקבלים את ההגעה על ההרשמה שלהם
  let e = p.enr.find((x) => x.svc === svc && enrolled(x, d));
  if (!e) p.enr.push((e = { id: `g${++w.seq}`, svc, start: d, end: d, status: "ended", by: "companion", why: GUEST, att: [] }));
  r.charged[e.id] = attend(w, p, e, d, r.price);
  r.came.push(e.id);
  r.guests--;
  r.rev++;
  r.log.push({ rev: r.rev, by, at: w.day, n: r.n, came: r.came.length, guests: r.guests, why: "אורח שויך" });
  (w.ops.ses ??= {})[sesKey(svc, d)] = r;
}

/** מפגשים מהחודש האחרון עם אורחים שעוד לא שויכו, לפי קבוצות */
export function openGuests(w: World, services: Set<string>): { svc: string; day: number; left: number }[] {
  return Object.values(w.ops.ses ?? {})
    .filter((r) => r.guests > 0 && services.has(r.svc) && r.day >= w.day - 31)
    .map((r) => ({ svc: r.svc, day: r.day, left: r.guests }))
    .sort((a, b) => b.day - a.day);
}
