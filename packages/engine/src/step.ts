// השלב האחד שכל פעולה עוברת בו: הרשאה, רישום, ביצוע ותשובה. הדפדפן והשרת קוראים לו, ואין דרך אחרת לשנות את העולם.
import { may, split, type User } from "./access";
import { apply } from "./rules";
import type { Action, Role, World } from "./types";

/** גרסת המנוע. עולה בכל שינוי שאותה פעולה נותנת בו תוצאה אחרת. ההתנהגות הקודמת נשמרת לאירועים שנרשמו לפניו */
export const ENGINE = 1;
/** שעון היום, וערכי הפתיחה של ההקמה. לא משתמש, ולכן אי אפשר להיכנס בשמו */
export const SYSTEM: User = { id: "system", name: "מערכת", role: "ops", hq: true };

export interface Event {
  id: string;
  actor: string;
  role: Role;
  /** היום במערכת בזמן הרישום */
  day: number;
  engine: number;
  /** גרסת הכללים שהייתה בתוקף */
  rules: number;
  /** בלי שמות וטלפונים. הם נשמרים בנפרד */
  action: Action;
}
export interface Identity { ext: string; first: string; last: string; phone: string }
export type Answer = { ok: true; event: Event } | { ok: false; why: string };
type Who = (ext: string) => Identity | undefined;

export const DENIED = "הפעולה לא מותרת לתפקיד הזה";
/** הסיבה שפעולה לא מותרת, או null. שעון היום וערכי הפתיחה שמורים למערכת עצמה */
export const refusal = (w: World, u: User, a: Action): string | null =>
  (u === SYSTEM ? a.t === "tick" || a.t === "rules" : a.t !== "tick" && may(w, u, a)) ? null : DENIED;

/** מריץ פעולה שכבר נרשמה, בפעם הראשונה או בבנייה מחדש מהיומן */
export function redo(w: World, a: Action, who: Who) {
  apply(w, a);
  if (a.t === "import") named(w, who);
  w.agg = undefined;
}
/** מחזיר לתיקים את השמות והטלפונים, שלא נמצאים באירועים */
export function named(w: World, who: Who) {
  for (const p of w.people) if (p.ext && !p.first) { const x = who(p.ext); if (x) Object.assign(p, { first: x.first, last: x.last, phone: x.phone }); }
}

export interface Book<R> { who: Who; record: (e: Event, ids: Identity[]) => R }
/** רישום לפני ביצוע: אם הרישום נכשל, העולם לא השתנה. רישום שממתין למסד מחזיר תשובה שממתינים לה */
export function step(w: World, u: User, a: Action, id: string, book: Book<void>): Answer;
export function step(w: World, u: User, a: Action, id: string, book: Book<Promise<void>>): Answer | Promise<Answer>;
export function step(w: World, u: User, a: Action, id: string, book: Book<void | Promise<void>>): Answer | Promise<Answer> {
  const why = refusal(w, u, a);
  if (why) return { ok: false, why };
  const { a: action, ids } = split(a);
  const event: Event = { id, actor: u.id, role: u.role, day: w.day, engine: ENGINE, rules: w.rules.version, action };
  const run = (): Answer => { redo(w, action, book.who); return { ok: true, event }; };
  const kept = book.record(event, ids);
  return kept instanceof Promise ? kept.then(run) : run();
}
