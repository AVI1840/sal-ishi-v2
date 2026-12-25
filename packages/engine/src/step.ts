// השלב היחיד שבו פעולה נכנסת למערכת: צורה, הרשאה, תוכן, רישום, ביצוע ותשובה. הדפדפן והשרת קוראים לו, ולכן הכללים זהים.
import { fromSample } from "./intake";
import { key, may, split, type Identity, type User } from "./access";
import { clean, refuse, said } from "./checks";
import type { Action, Role, World } from "./types";
import { ENGINE, type Ctx } from "./version";
import { apply } from "./world";

export { ENGINE };
/** שעון היום וערכי הפתיחה. לא משתמש, ולכן אי אפשר להיכנס בשמו */
export const SYSTEM: User = { id: "system", name: "מערכת", role: "ops", hq: true };

export type { Identity };
export type Who = (ext: string) => Omit<Identity, "ext" | "over"> | undefined;
/** שמירת פרטים בזיכרון: בקליטה הראשון קובע, ובעדכון השדות החדשים מחליפים */
export function keep(names: Map<string, Identity>, ids: Identity[]) {
  for (const i of ids) {
    const old = names.get(i.ext);
    if (!old || i.over) names.set(i.ext, { ...old, ...i });
  }
}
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
  /** נתוני תרגול: קולטים רק את קובץ הדוגמה */
  samplesOnly?: boolean;
}
/** shape: הבקשה לא תקינה. denied: לא מותר לתפקיד. rule: המצב או התוכן לא מאפשרים */
export type Why = "shape" | "denied" | "rule";
/** say: משפט למשתמש. מה בוצע, או מה לא עבר ומה עושים */
export type Outcome = { ok: true; entry: Entry; say: string } | { ok: false; why: Why; say: string };
const SAY = { shape: "הבקשה לא תקינה. לרענן ולנסות שוב", denied: "הפעולה לא מותרת לתפקיד הזה" };

/** קידום יום שמור לשעון המערכת, ובתרגול גם למטה. כל השאר לפי ההרשאות */
const allowed = (w: World, u: User, a: Action, practice: boolean) =>
  a.t === "tick" ? u === SYSTEM || (practice && !!u.hq) : (u === SYSTEM && a.t === "rules") || may(w, u, a);

/** מריץ פעולה שכבר נרשמה: בפעם הראשונה, או בבנייה מחדש מהיומן. מי ובאיזו גרסה, לפי הרישום */
export function redo(w: World, e: Pick<Entry, "actor" | "engine" | "action">, who: Who) {
  const ctx: Ctx = { by: e.actor, engine: e.engine };
  apply(w, e.action, ctx);
  if (e.action.t === "import" || e.action.t === "edit") named(w, who);
  w.agg = undefined;
}
/** מחזיר לתיקים את השמות ופרטי הקשר, שלא נמצאים ברישום */
export function named(w: World, who: Who) {
  for (const p of w.people) {
    const x = who(key(p));
    if (!x) continue;
    if (p.ext) Object.assign(p, { first: x.first || p.first, last: x.last || p.last });
    if (x.phone) p.phone = x.phone;
    if (x.address !== undefined) p.address = x.address || undefined;
    if (x.contact !== undefined) p.contact = x.contact ?? undefined;
  }
}

export function step(w: World, u: User, a: Action, book: Book<void>): Outcome;
export function step(w: World, u: User, a: Action, book: Book<Promise<void>>): Outcome | Promise<Outcome>;
export function step(w: World, u: User, a: Action, book: Book<void | Promise<void>>): Outcome | Promise<Outcome> {
  const x = clean(a);
  if (!x) return { ok: false, why: "shape", say: SAY.shape };
  if (!allowed(w, u, x, !!book.practice)) return { ok: false, why: "denied", say: SAY.denied };
  const stop = book.samplesOnly && x.t === "import" && !fromSample(x.nb, x.rows, x.upd) ? "בנתוני תרגול קולטים רק את קובץ הדוגמה" : refuse(w, x, u);
  if (stop !== null) return { ok: false, why: "rule", say: stop };
  const { a: action, ids } = split(x, w);
  const entry: Entry = { actor: u.id, role: u.role, day: w.day, engine: ENGINE, rules: w.rules.version, action };
  const run = (): Outcome => {
    redo(w, entry, book.who);
    return { ok: true, entry, say: said(x) };
  };
  const kept = book.record(entry, ids);
  return kept instanceof Promise ? kept.then(run) : run();
}
