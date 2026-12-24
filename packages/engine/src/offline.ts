// בלי רשת: התמונה האחרונה מהשרת, ועליה הפעולות שמחכות, באותם כללים ובאותן הרשאות.
// זו תצוגה בלבד. הרישום נעשה בשרת, כשהפעולות מגיעות אליו.
import type { User } from "./access";
import { tpl } from "./core";
import { keep, redo, step, ENGINE, type Book, type Identity } from "./step";
import type { Action, World } from "./types";
import { dm } from "./util";

export interface Result {
  ok: boolean;
  say: string;
  /** מונה הרשומות לפני הפעולה, והמזהים שהיא יצרה */
  from: number;
  made: string[];
}

function ids(x: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(x)) for (const y of x) ids(y, out);
  else if (x && typeof x === "object") {
    const id = (x as { id?: unknown }).id;
    if (typeof id === "string") out.add(id);
    for (const y of Object.values(x)) ids(y, out);
  }
  return out;
}
const known = (w: World) => ids([w.people, w.past, w.services, w.ops, w.comps, w.nbs]);

export function preview(base: World, u: User, actions: Action[], today?: number, practice = false): { world: World; results: Result[] } {
  let w = structuredClone(base);
  // ביום חדש התמונה השמורה מתקדמת, כדי שדיווח לא יירשם על אתמול
  if (today !== undefined && today > w.day) redo(w, { actor: "system", engine: ENGINE, action: { t: "tick", days: today - w.day } }, () => undefined);
  const names = new Map<string, Identity>();
  const book: Book<void> = { practice, who: (x) => names.get(x), record: (_, xs) => keep(names, xs) };
  const results = actions.map((a): Result => {
    const from = w.seq;
    const next = structuredClone(w);
    try {
      const r = step(next, u, a, book);
      if (!r.ok) return { ok: false, say: r.say, from, made: [] };
      const had = known(w);
      const made = [...known(next)].filter((id) => !had.has(id));
      w = next;
      return { ok: true, say: r.say, from, made };
    } catch {
      return { ok: false, say: "אפשר לדעת רק כשתהיה רשת", from, made: [] };
    }
  });
  // סיכומים שחושבו בשרת נשארים: כאן אין את כל הנתונים כדי לחשב אותם מחדש
  w.agg = base.agg;
  return { world: w, results };
}

export const shiftId = (id: string, by: number) => id.replace(/(\d+)(?=[a-z]?$)/, (n) => String(Number(n) + by));

/** מחליף מזהים שנוצרו בלי רשת במזהים של השרת. רק התאמה מלאה של ערך */
export function remap<A>(a: A, map: Record<string, string>): A {
  if (typeof a === "string") return (Object.hasOwn(map, a) ? map[a] : a) as A;
  if (Array.isArray(a)) return a.map((x) => remap(x, map)) as A;
  if (a && typeof a === "object") return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, remap(v, map)])) as A;
  return a;
}

const NAMES: Partial<Record<Action["t"], string>> = { verify: "אימות הגעה", verifyset: "הכרעה באימות",
  report: "דיווח נוכחות", fix: "תיקון נוכחות", fixask: "בקשת תיקון", svcoff: "ביטול מפגש", deliver: "אישור אספקה",
  enroll: "רישום לשירות", propose: "הצעה לשירות", leave: "הפסקת שירות", swap: "החלפת שירות", cancel: "ביטול הגעה", guest: "שיוך אורח",
  talk: "תיעוד שיחה", noanswer: "לא הייתה תשובה", welcome: "שיחת היכרות", measure: "שאלות המדידה", edit: "עדכון פרטים", case: "דיווח על אירוע",
  hospital: "עדכון אשפוז", book: "קביעת שיחה או ביקור", view: "פתיחת תיק", exit: "יציאה מהתוכנית", limit: "שאלת הבטיחות",
};
/** מה הייתה הפעולה, במילים של מי שעשה אותה */
export function describeAction(w: World, a: Action): string {
  const x = a as { pid?: string; svc?: string; day?: number };
  const p = x.pid ? w.people.find((y) => y.id === x.pid) : undefined;
  const s = x.svc ? w.services.find((y) => y.id === x.svc) : undefined;
  return [NAMES[a.t] ?? "פעולה", p ? `${p.first} ${p.last}`.trim() : "", s ? tpl(s).name : "", s && x.day !== undefined ? dm(x.day) : ""].filter(Boolean).join(", ");
}
