// תקציב מול ביצוע לחודש: התקרה לפי מספר המשתתפים, והביצוע לפי המפגשים שבחשבון.
import { COST } from "./data";
import { payments } from "./ops";
import type { World } from "./types";
import { monthEnd } from "./util";

export function budget(w: World, month: number, nb?: string) {
  const end = monthEnd(month);
  const here = (p: { nb: string; joined: number }) => (!nb || p.nb === nb) && p.joined < end;
  const people = w.people.filter(here).length;
  const rows = payments(w, month, nb);
  const sum = rows.reduce((a, r) => a + r.sum, 0);
  const relief = rows.reduce((a, r) => a + r.relief, 0);
  const spent = (w.ops.comm ?? []).filter((x) => (!nb || x.nb === nb) && x.day >= month && x.day < end).reduce((a, x) => a + x.sum, 0);
  const joined = w.people.filter((p) => here(p) && p.joined >= month).length;
  return {
    people,
    /** הצטרפו במהלך החודש: התקרה שלהם מלאה, והשימוש רק מחלק מהחודש */
    joined,
    /** הסל האישי של כל משתתף */
    services: { plan: people * COST.wallet, actual: sum - relief },
    /** תקציב הקהילה: הנחות והוצאות משותפות */
    community: { plan: people * COST.community, actual: relief + spent },
  };
}
