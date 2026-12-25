// כסף אחרי הדיווח: על אילו ימים יש הסכם, ומה קורה כשמתקנים חודש שכבר אושר.
import { everyone, svcOf } from "./core";
import { isHeld } from "./verify";
import type { Provider, World } from "./types";
import { monthStart } from "./util";

const ALWAYS = -1e9;
/** יש הסכם ביום הזה. להסכם שנרשם לפני שנשמרו תקופות אין יום התחלה ידוע */
export const covered = (p: Provider | undefined, d: number) =>
  !!p && (p.terms ? p.terms.some(([from, to]) => from <= d && d <= to) : p.docs.agreement !== undefined && d <= p.docs.agreement);
export const agreed = (p: Provider | undefined) => !!p && (p.terms ? p.terms.length > 0 : p.docs.agreement !== undefined);

/** עדכון הסכם מתחיל תקופה חדשה ביום העדכון. מה שלא היה מכוסה לפני כן לא נעשה מכוסה */
export function sign(p: Provider, until: number | null, day: number) {
  const old: [number, number][] = p.terms ?? (p.docs.agreement === undefined ? [] : [[ALWAYS, p.docs.agreement]]);
  const stop = until !== null && until < day ? until : day - 1;
  p.terms = old.flatMap(([from, to]): [number, number][] => (from <= Math.min(to, stop) ? [[from, Math.min(to, stop)]] : []));
  if (until !== null && until >= day) p.terms.push([day, until]);
}

/** כל מה שחויב על מפגשי הקבוצה ביום אחד: מהאנשים ומתקציב הקהילה */
export function total(w: World, svc: string, d: number) {
  let n = 0;
  for (const p of everyone(w)) {
    const own = new Set(p.enr.filter((e) => e.svc === svc).map((e) => e.id));
    if (!own.size) continue;
    for (const xs of [p.led, p.sub ?? []]) for (const l of xs) if (l[0] === d && own.has(l[2])) n += l[1];
  }
  return n;
}
/** שינוי בנוכחות של חודש שאושר לא משנה את החשבון. ההפרש נרשם כזיכוי או חיוב לחשבון הבא */
export function settle(w: World, svc: string, d: number, change: () => void) {
  const s = svcOf(w, svc);
  const month = monthStart(d);
  const paid = w.ops.pay[`${month}|${s.provider}`];
  // מפגש שלא נכנס לחשבון כי היה בבדיקה ישולם כולו כשיוכרע, ולכן לא נרשם עליו הפרש
  const owed = !!paid?.held?.some((h) => h.svc === svc && h.day === d) && isHeld(w, svc, d);
  const approved = !!paid && !owed;
  const before = approved ? total(w, svc, d) : 0;
  change();
  if (!approved || !covered(w.ops.prov.find((p) => p.name === s.provider), d)) return;
  adjust(w, svc, d, total(w, svc, d) - before);
}
/** זיכוי או חיוב לחשבון הבא */
export function adjust(w: World, svc: string, d: number, sum: number) {
  if (sum) (w.ops.adj ??= []).push({ id: `a${++w.seq}`, prov: svcOf(w, svc).provider, month: monthStart(d), svc, day: d, sum, at: w.day });
}

/** מי שדיווח, תיקן או אישר תיקון באחד המפגשים שבחשבון */
export function handled(w: World, user: string, prov: string, month: number, also: { svc: string; day: number }[] = []): boolean {
  const own = new Set(w.services.filter((s) => s.provider === prov).map((s) => s.id));
  const extra = new Set(also.map((x) => `${x.svc}|${x.day}`));
  const mine = (svc: string, day: number) => own.has(svc) && (monthStart(day) === month || extra.has(`${svc}|${day}`));
  return Object.values(w.ops.ses ?? {}).some((r) => mine(r.svc, r.day) && r.log.some((l) => l.by === user))
    || (w.ops.asks ?? []).some((a) => mine(a.svc, a.day) && a.doneBy === user)
    || Object.values(w.ops.ver ?? {}).some((v) => mine(v.svc, v.day) && v.resBy === user);
}
