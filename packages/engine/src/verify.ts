// אימות מדגמי: כמה מההגעות נבחרות לשאלה "היה או לא היה". אי התאמה מעכבת את המפגש עד שהרכזת מכריעה.
import { session, sesKey } from "./attendance";
import { compNow, svcOf } from "./core";
import type { Check, Person, World } from "./types";
import { hash } from "./util";

/** אחוזי המדגם, מתי מפעיל נחשב חדש, וכמה ימים אחורה שואלים */
export const VERIFY = { rate: 5, newRate: 20, newDays: 90, window: 14, late: 62 };
export const vKey = (svc: string, day: number, eid: string) => `${svc}|${day}|${eid}`;

/** היום שבו כל מפעיל התחיל לעבוד, לפי הקבוצה הראשונה שלו */
export function since(w: World): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of w.services) out[s.provider] = Math.min(out[s.provider] ?? s.opened, s.opened);
  return out;
}
const first = (w: World, prov: string) => (w.agg?.since as Record<string, number> | undefined)?.[prov] ?? since(w)[prov] ?? 0;

/** האם ההגעה הזאת נבחרה. הבחירה נשענת על המזהה מקובץ הזכאות, שלא נשלח למפעיל */
export function sampled(w: World, svc: string, day: number, eid: string, p?: Person): boolean {
  const s = svcOf(w, svc);
  if (!s?.hour) return false;
  const who = p ?? w.people.find((x) => x.enr.some((e) => e.id === eid));
  const rate = day - first(w, s.provider) < VERIFY.newDays ? VERIFY.newRate : VERIFY.rate;
  return hash("verify", svc, day, eid, who?.ext ?? who?.id ?? "") < rate / 100;
}

/** מה מחכה לתשובה: ההגעות שנבחרו, של האנשים של מלווה אחת */
export function pending(w: World, comp: string): { pid: string; eid: string; svc: string; day: number }[] {
  const out: { pid: string; eid: string; svc: string; day: number }[] = [];
  for (const p of w.people) {
    if (compNow(w, p) !== comp) continue;
    for (const e of p.enr) for (let i = e.att.length - 1; i >= 0 && e.att[i]![0] >= w.day - VERIFY.window; i--) {
      const [day, k] = e.att[i]!;
      if (k === "came" && day <= w.day && !w.ops.ver?.[vKey(e.svc, day, e.id)] && sampled(w, e.svc, day, e.id, p)) out.push({ pid: p.id, eid: e.id, svc: e.svc, day });
    }
  }
  return out.sort((a, b) => b.day - a.day);
}

/** אי התאמות שעוד לא הוכרעו */
export const disputes = (w: World): Check[] => Object.values(w.ops.ver ?? {}).filter((x) => !x.came && !x.res);
/** המפגש מעוכב: יש בו אי התאמה פתוחה */
export const isHeld = (w: World, svc: string, day: number) => disputes(w).some((x) => x.svc === svc && x.day === day);
/** מי שדיווח או תיקן את המפגש */
export const reportedBy = (w: World, svc: string, day: number, user: string) => !!w.ops.ses?.[sesKey(svc, day)]?.log.some((l) => l.by === user) || session(w, svc, day)?.by === user;
