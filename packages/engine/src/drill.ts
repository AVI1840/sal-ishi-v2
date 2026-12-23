// מהסכום בחשבון עד המפגש הבודד: ממה הוא מורכב, מי דיווח ומה תוקן. בלי שמות של משתתפים.
import { sesKey } from "./attendance";
import { gaps, type Part, type PayDay, type PayRow } from "./ops";
import type { Service, Session, World } from "./types";
import { monthEnd } from "./util";

export interface DrillSession extends PayDay {
  /** הרשומה של המפגש. במפגשים ישנים אין */
  rec?: Session;
  /** היה צריך להתקיים ולא דווח */
  missing: boolean;
  /** תוקן אחרי שהחשבון אושר. ההפרש עובר לחשבון הבא */
  changed: boolean;
}
export interface DrillLine { s: Service; came: number; missed: number; sum: number; full: Part; part: Part; late: Part; sessions: DrillSession[] }

const total = (xs: PayDay[], k: "full" | "part" | "late"): Part => xs.reduce((a, d): Part => [a[0] + (d[k]?.[0] ?? 0), a[1] + (d[k]?.[1] ?? 0)], [0, 0] as Part);

export function drill(w: World, r: PayRow): DrillLine[] {
  const frozen = !!r.paid?.lines && r.paid.st !== "failed";
  const gone = frozen ? [] : gaps(w, r.month, Math.min(monthEnd(r.month), w.day));
  return r.lines.map((l) => {
    const sessions: DrillSession[] = l.days.map((d) => {
      const rec = w.ops.ses?.[sesKey(l.s.id, d.day)];
      return { ...d, rec, missing: false, changed: frozen && !!w.ops.adj?.some((a) => a.svc === l.s.id && a.day === d.day) };
    });
    for (const g of gone) if (g.s.id === l.s.id) {
      const x = sessions.find((y) => y.day === g.day);
      if (x) x.missing = true;
      else sessions.push({ day: g.day, came: 0, sum: 0, missing: true, changed: false });
    }
    sessions.sort((a, b) => a.day - b.day);
    return { s: l.s, came: l.came, missed: l.missed, sum: l.sum, full: total(l.days, "full"), part: total(l.days, "part"), late: total(l.days, "late"), sessions };
  });
}
