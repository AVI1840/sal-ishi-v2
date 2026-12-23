// למה השירות הזה בסל: נרשם פעם אחת, כשבוחרים, ומוצג במילים לאדם ולמלווה.
import { GOALS } from "./data";
import { open, say, tpl } from "./core";
import type { BarrierId, Person, Pick, Service, World } from "./types";

/** הסיבה מתוך מה שהאדם אמר עד לרגע הבחירה. b: קושי שהוחלט עליו בשיחה */
export function reasonOf(w: World, p: Person, s: Service, by: Pick["by"], b?: BarrierId): Pick {
  const t = tpl(s);
  const g = p.goals.find((x) => t.goals.includes(x));
  const h = b ?? open(p).find((x) => t.helps.includes(x));
  return { by, ...(g ? { g } : {}), ...(h ? { b: h } : {}), v: w.rules.version, day: w.day };
}
const HELPS: Record<BarrierId, string> = {
  fall: "עובדים שם על יציבות", shy: "קבוצה קטנה, קל להכיר", digital: "לומדים לאט, על הטלפון שלך", mood: "יש שם מי שמקשיב",
  hours: "השעה נוחה יותר", far: "קרוב יותר לבית", alone: "לא הולכים לבד",
};
/** שורה אחת לאדם עצמו. מי בחר, ומה הוביל לזה */
export function whyMine(x: Pick, comp: string, st: "active" | "wait" | "proposed" | "ended" = "active"): string {
  const who = x.by === "self" ? "בחרת בזה" : x.by === "comp" ? `${comp} הציעה` : "המערכת הציעה";
  const why = x.b && x.by === "comp" ? HELPS[x.b] : x.g ? `חשוב לך ${GOALS[x.g].self}` : x.b ? HELPS[x.b] : "";
  return `${who}${why ? `, כי ${why}` : ""}.${x.by !== "self" && st === "active" ? " אישרת." : ""}`;
}
/** אותה סיבה למלווה, עם גרסת הכללים */
export function whyFor(p: Person, x: Pick, st: "active" | "wait" | "proposed" | "ended" = "active"): string {
  const ok = st === "active" ? `, ${say(p, "והוא אישר", "והיא אישרה")}` : "";
  const who = x.by === "self" ? say(p, "בחר לבד", "בחרה לבד") : x.by === "comp" ? `הצעה של המלווה${ok}` : `הצעה של המערכת${ok}`;
  const why = [x.g && `חשוב ${say(p, "לו", "לה")} ${GOALS[x.g].about}`, x.b && HELPS[x.b]].filter(Boolean).join(", ");
  return `${who}. ${why ? `${why}. ` : ""}כללים: גרסה ${x.v}.`;
}
