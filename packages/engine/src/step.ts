// השלב היחיד שבו פעולה נכנסת למערכת: הרשאה, רישום, ביצוע ותשובה. הדפדפן והשרת קוראים לו, ולכן הכללים זהים.
import { may, split, type User } from "./access";
import type { Action, Role, World } from "./types";
import { apply } from "./world";

/** גרסת המנוע. נרשמת לכל אירוע, ועולה כשאותה פעולה נותנת תוצאה אחרת */
export const ENGINE = 1;
/** שעון היום וערכי הפתיחה. לא משתמש, ולכן אי אפשר להיכנס בשמו */
export const SYSTEM: User = { id: "system", name: "מערכת", role: "ops", hq: true };

export type Identity = ReturnType<typeof split>["ids"][number];
export type Who = (ext: string) => Omit<Identity, "ext"> | undefined;
/** מה שנרשם ביומן. בלי שמות וטלפונים: הם נשמרים בנפרד */
export interface Entry {
  actor: string;
  role: Role;
  /** היום במערכת בזמן הרישום */
  day: number;
  engine: number;
  /** גרסת הכללים שהייתה בתוקף */
  rules: number;
  action: Action;
}
export interface Book<R = void> {
  who: Who;
  /** שומר את הרישום ואת השמות. אם הוא נכשל, שום דבר לא השתנה */
  record: (e: Entry, ids: Identity[]) => R;
  /** נתוני תרגול: המטה רשאי לקדם יום */
  practice?: boolean;
}
export type Outcome = { ok: true; entry: Entry } | { ok: false; why: "denied" };

/** קידום יום שמור לשעון המערכת, ובתרגול גם למטה. כל השאר לפי ההרשאות */
const allowed = (w: World, u: User, a: Action, practice: boolean) =>
  a.t === "tick" ? u === SYSTEM || (practice && !!u.hq) : (u === SYSTEM && a.t === "rules") || may(w, u, a);

/** מריץ פעולה שכבר נרשמה: בפעם הראשונה, או בבנייה מחדש מהיומן */
export function redo(w: World, a: Action, who: Who) {
  apply(w, a);
  if (a.t === "import") named(w, who);
  w.agg = undefined;
}
/** מחזיר לתיקים את השמות והטלפונים, שלא נמצאים ברישום */
export function named(w: World, who: Who) {
  for (const p of w.people) if (p.ext && !p.first) {
    const x = who(p.ext);
    if (x) Object.assign(p, { first: x.first, last: x.last, phone: x.phone });
  }
}

export function step(w: World, u: User, a: Action, book: Book<void>): Outcome;
export function step(w: World, u: User, a: Action, book: Book<Promise<void>>): Outcome | Promise<Outcome>;
export function step(w: World, u: User, a: Action, book: Book<void | Promise<void>>): Outcome | Promise<Outcome> {
  if (!allowed(w, u, a, !!book.practice)) return { ok: false, why: "denied" };
  const { a: action, ids } = split(a);
  const entry: Entry = { actor: u.id, role: u.role, day: w.day, engine: ENGINE, rules: w.rules.version, action };
  const run = (): Outcome => {
    redo(w, action, book.who);
    return { ok: true, entry };
  };
  const kept = book.record(entry, ids);
  return kept instanceof Promise ? kept.then(run) : run();
}
