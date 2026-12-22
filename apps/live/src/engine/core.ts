// חישובים על אדם ושירות: ארנק, מפגשים, אפשרות הרשמה, סיכוי הגעה. בלי מצב פנימי.
import { BARRIERS, COPAY, T, WALLET } from "./data";
import type { BarrierId, Enrollment, Person, Service, Template, World } from "./types";
import { clamp, monthEnd, monthStart, sum, wd } from "./util";

export const pts = (t: Template) => Math.round(t.price * (1 - (COPAY[t.tier] ?? 0)));
export const extra = (t: Template) => t.price - pts(t);
export const tpl = (s: Service) => T[s.tpl]!;
export const capOf = (s: Service) => s.cap ?? T[s.tpl]!.cap;
/** השירות עובד היום: נפתח, ולא הוקפא או נסגר */
export const runs = (w: World, s: Service) => !s.status && s.opened <= w.day;
const index = new WeakMap<World, { n: number; m: Map<string, Service> }>();
export function svcOf(w: World, id: string): Service {
  let x = index.get(w);
  if (!x || x.n !== w.services.length) index.set(w, (x = { n: w.services.length, m: new Map(w.services.map((s) => [s.id, s])) }));
  return x.m.get(id)!;
}
export const person = (w: World, id: string) => w.people.find((p) => p.id === id)!;
export const open = (p: Person): BarrierId[] => p.barriers.filter((b) => b.solved === undefined).map((b) => b.id);
export const active = (p: Person) => p.enr.filter((e) => e.status === "active");

/** ימי המפגשים של שירות בין from (כולל) ל-to (לא כולל) */
export function sessions(s: Service, from: number, to: number): number[] {
  const out: number[] = [];
  if (s.status) return out;
  for (let d = Math.max(from, s.opened); d < to; d++) if (s.days.includes(wd(d))) out.push(d);
  return out;
}
export const recorded = (e: Enrollment, d: number) => e.att.some((a) => a[0] === d);

export interface Wallet {
  total: number;
  used: number;
  held: number;
  free: number;
}
/** הארנק החודשי: מה נוצל (מפגשים שהתקיימו) ומה שמור למפגשים שנותרו החודש. */
export function wallet(w: World, p: Person): Wallet {
  const a = monthStart(w.day);
  const b = monthEnd(w.day);
  let used = 0;
  for (let i = p.led.length - 1; i >= 0 && p.led[i]![0] >= a; i--) used += p.led[i]![1];
  let held = 0;
  for (const e of p.hospital === undefined ? active(p) : []) {
    const s = svcOf(w, e.svc);
    if (tpl(s).kind === "product") continue;
    held += sessions(s, Math.max(w.day, e.start), b).filter((d) => !recorded(e, d)).length * pts(tpl(s));
  }
  held = Math.min(held, WALLET - used);
  return { total: WALLET, used, held, free: WALLET - used - held };
}
/** חיוב מפגש. בחודש ארוך, שבו המפגש האחרון עובר את הסל, נגבית רק היתרה. */
export function charge(p: Person, day: number, n: number, id: string) {
  const a = monthStart(day);
  let used = 0;
  for (let i = p.led.length - 1; i >= 0 && p.led[i]![0] >= a; i--) used += p.led[i]![1];
  const x = Math.min(n, WALLET - used);
  if (x > 0) p.led.push([day, x, id]);
}
export const perMonth = (s: Service) => (tpl(s).kind === "product" ? pts(tpl(s)) : Math.round(s.days.length * 4.33 * pts(tpl(s))));
/** כמה נקודות יורדות מהארנק עד סוף החודש אם נרשמים היום */
export function costNow(w: World, s: Service) {
  if (tpl(s).kind === "product") return pts(tpl(s));
  return sessions(s, w.day + 1, monthEnd(w.day)).length * pts(tpl(s));
}

export const slot = (s: Service) => (s.hour ? Number(s.hour.slice(0, 2)) + Number(s.hour.slice(3)) / 60 : 0);
export function clash(w: World, p: Person, s: Service, ignore?: string): Service | null {
  for (const e of active(p)) {
    if (e.id === ignore) continue;
    const o = svcOf(w, e.svc);
    if (o.days.some((d) => s.days.includes(d)) && Math.abs(slot(o) - slot(s)) < 1.25) return o;
  }
  return null;
}

export type Block = { code: "closed" | "same" | "move" | "clash" | "points" | "month" | "full"; text: string; other?: string };
/** מה מונע הרשמה, אם משהו מונע. "full" אינו חסימה: אפשר להיכנס להמתנה. */
export function check(w: World, p: Person, s: Service, ignore?: string): Block | null {
  const t = tpl(s);
  if (s.status) return { code: "closed", text: s.status === "closed" ? "השירות נסגר" : "השירות לא פעיל כרגע" };
  if (p.enr.some((e) => e.id !== ignore && e.svc === s.id && (e.status === "active" || e.status === "wait"))) return { code: "same", text: "כבר בסל" };
  if (p.mobility === "home" && !["home", "remote", "product"].includes(t.kind) && t.key !== "talk") return { code: "move", text: "השירות מתקיים מחוץ לבית" };
  if (p.mobility === "walker" && !t.walker) return { code: "move", text: "לא מתאים להליכון" };
  const c = clash(w, p, s, ignore);
  if (c) return { code: "clash", text: `באותה שעה עם ${tpl(c).short}`, other: c.id };
  const old = ignore ? p.enr.find((e) => e.id === ignore) : undefined;
  const back = old ? costHeld(w, old) : 0;
  const wa = wallet(w, p);
  const need = costNow(w, s);
  if (need > wa.free + back) return { code: "points", text: `חסרות ${need - wa.free - back} נקודות החודש` };
  const month = sum(active(p).filter((e) => e.id !== ignore), (e) => (tpl(svcOf(w, e.svc)).kind === "product" ? 0 : perMonth(svcOf(w, e.svc))));
  if (t.kind !== "product" && month + perMonth(s) > WALLET) return { code: "month", text: "בחודש מלא זה עובר את הסל" };
  if (s.taken >= capOf(s)) return { code: "full", text: "הקבוצה מלאה" };
  return null;
}
const costHeld = (w: World, e: Enrollment) => {
  const s = svcOf(w, e.svc);
  return sessions(s, Math.max(w.day, e.start), monthEnd(w.day)).filter((d) => !recorded(e, d)).length * pts(tpl(s));
};

/** אילו חסמים פתוחים של האדם פוגשים את השירות הזה */
export function hits(p: Person, s: Service, e?: Enrollment): BarrierId[] {
  const t = tpl(s);
  const away = !["home", "remote", "product"].includes(t.kind);
  return open(p).filter((b) => {
    if (t.helps.includes(b)) return false;
    if (b === "alone") return t.hard.includes("alone") && !e?.buddy;
    if (b === "hours") return away && (p.morning ? slot(s) >= 15.5 : slot(s) <= 9.5);
    if (b === "far") return away && s.walk > 8;
    if (b === "mood") return away;
    if (b === "digital") return away && !e?.reminder;
    return t.hard.includes(b);
  });
}
const PEN: Record<BarrierId, number> = { alone: 0.34, fall: 0.36, digital: 0.12, hours: 0.3, far: 0.27, shy: 0.28, mood: 0.26 };
/** סיכוי הגעה בסימולציה. זה המודל שמניע את נתוני ההדגמה, לא חיזוי על אדם אמיתי. */
export function chance(p: Person, s: Service, e: Enrollment): number {
  let x = 0.9;
  // מי שכבר רגיל להגיע לשירות הזה מושפע פחות מקושי חדש
  const l = e.att.slice(-6);
  const habit = l.length >= 5 && l.filter((a) => a[1] === "came").length >= 4 ? 0.35 : 1;
  for (const b of hits(p, s, e)) x -= PEN[b] * habit;
  if (!tpl(s).goals.some((g) => p.goals.includes(g))) x -= 0.12;
  if (e.buddy) x += 0.06;
  if (e.reminder) x += 0.04;
  if (trailing(e) >= 2) x *= 0.72;
  return clamp(x, 0.08, 0.97);
}
/** מפגשים רצופים בלי הגעה, מהסוף */
export function trailing(e: Enrollment, after = -1e9): number {
  let n = 0;
  for (let i = e.att.length - 1; i >= 0; i--) {
    const [d, k] = e.att[i]!;
    if (d <= after) break;
    if (k === "missed") n++;
    else if (k === "came") break;
  }
  return n;
}
export function lastCame(p: Person): number {
  let m = -1e9;
  for (const e of p.enr) for (let i = e.att.length - 1; i >= 0; i--) if (e.att[i]![1] === "came") { m = Math.max(m, e.att[i]![0]); break; }
  return m;
}
export function util30(w: World, p: Person) {
  let u = 0;
  for (let i = p.led.length - 1; i >= 0 && p.led[i]![0] >= w.day - 30; i--) u += p.led[i]![1];
  return u / WALLET;
}
export const came = (p: Person, from: number, to: number) => sum(p.enr, (e) => e.att.filter((a) => a[1] === "came" && a[0] >= from && a[0] < to).length);
export const full = (p: Pick<Person, "first" | "last">) => (p.last.length === 1 ? `${p.first} ${p.last}׳` : `${p.first} ${p.last}`.trim() || "ללא פרטים");
export const say = (p: Person, m: string, f: string) => (p.g === "m" ? m : f);
export const nextOf = (w: World, e: Enrollment, from = w.day) => {
  const s = svcOf(w, e.svc);
  return sessions(s, Math.max(from, e.start), from + 21).find((d) => !recorded(e, d));
};

/** זיהוי חסמים בטקסט חופשי לפי מילות מפתח. המלווה מאשרת לפני שמירה. */
export function detect(text: string): BarrierId[] {
  const x = ` ${text.replace(/[.,!?;:"]/g, " ")} `;
  return (Object.keys(BARRIERS) as BarrierId[]).filter((b) => BARRIERS[b].words.some((v) => x.includes(v)));
}

/** מי מטפלת באדם היום: המלווה שלו, או המחליפה שלה בזמן היעדרות */
export const compNow = (w: World, p: Person): string => {
  const c = w.comps.find((x) => x.id === p.comp);
  return c?.away && c.away.until >= w.day ? c.away.cover : p.comp;
};
/** שכונות שכבר עובדות */
export const live = (w: World) => w.nbs.filter((n) => !n.setup);
