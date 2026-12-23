// השלב היחיד שבו פעולה של אדם נכנסת למערכת. הדפדפן והשרת קוראים לאותו שלב, ולכן הכללים זהים.
import { may, type User } from "./access";
import type { Action, World } from "./types";
import { apply } from "./world";

/** גרסת הכללים. נרשמת לכל אירוע, ועולה כשכלל משתנה */
export const ENGINE = 1;
export type Outcome = { ok: true } | { ok: false; why: "denied" | "failed" };

/** האם הפעולה מתקבלת. לא משנה דבר */
export const admit = (w: World, u: User, a: Action): Outcome => (may(w, u, a) ? { ok: true } : { ok: false, why: "denied" });
/** רושם פעולה שכבר התקבלה, גם בטעינה מחדש מהיומן */
export const record = (w: World, a: Action): void => apply(w, a);

/** "failed": הרישום נקטע, ומי שקרא צריך לבנות את המצב מחדש מהיומן */
export function perform(w: World, u: User, a: Action): Outcome {
  const r = admit(w, u, a);
  if (!r.ok) return r;
  try {
    record(w, a);
  } catch {
    return { ok: false, why: "failed" };
  }
  return r;
}
