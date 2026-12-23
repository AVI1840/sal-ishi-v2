// הכנת הנתונים לניסיונות העקיפה. בלי ייבוא של נתוני התרגול, כדי שבדיקה תוכל להחליף אותם.
import { happened, rosterOn } from "../src/attendance";
import { slot } from "../src/core";
import type { World } from "../src/types";

/** יום שני, 28.12.2026 */
export const NOW = new Date("2026-12-28T10:00:00");
export const STUDIO = "סטודיו תנועה";

/** קבוצה של הסטודיו שמתקיימת היום, וקבוצה אחרת באותה שעה */
export const groups = (w: World) => {
  const a = w.services.find((s) => s.nb === "pz" && s.provider === STUDIO && happened(s, w.day))!;
  const b = w.services.find((s) => s.nb === "pz" && s.id !== a.id && happened(s, w.day) && Math.abs(slot(s) - slot(a)) < 1.25)!;
  return { a, b };
};

/** אדם אחד שרשום לשתי קבוצות באותה שעה, כמו רשומה שנקלטה לפני הכלל */
export function legacy(w: World): World {
  const { a, b } = groups(w);
  const m = rosterOn(w, a.id, w.day).find((x) => x.p.comp !== "pz-c0" && !x.p.enr.some((e) => e.svc === b.id))!;
  m.p.enr.push({ id: "e-legacy", svc: b.id, start: w.day - 30, status: "active", by: "companion", att: [] });
  b.taken++;
  return w;
}
