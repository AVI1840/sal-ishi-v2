// נתוני תרגול שנראים כמו מערכת שמטפלים בה: נשארת עבודה להיום ומעט חריגים, ולא ערימה של חודש.
import type { World } from "@sal-ishi/engine/types";
import { gaps, roster } from "@sal-ishi/engine/ops";
import { queue } from "@sal-ishi/engine/triage";
import { hash } from "@sal-ishi/engine/util";
import { apply } from "@sal-ishi/engine/world";

/** כמה פניות באיחור נשארות לכל מלווה, וכמה מפגשים מהשבוע האחרון נשארים בלי דיווח */
const LATE = 2;
const UNREPORTED = 1;

export function tidy(w: World): World {
  // קודם הנוכחות, כי דיווח שמושלם יכול להוסיף פניות
  const open = gaps(w, w.day - 7, w.day).sort((a, b) => b.day - a.day);
  for (const g of open.slice(UNREPORTED)) {
    const here = (roster(w).get(g.s.id) ?? []).map((x) => x.e.id);
    apply(w, { t: "roll", svc: g.s.id, day: g.day, came: here.filter((id) => hash("came", id, g.day) < 0.85) });
  }
  // טיפול בפנייה אחת יכול לחשוף פנייה אחרת של אותו אדם, ולכן עוברים כמה פעמים
  for (let pass = 0; pass < 4; pass++)
    for (const c of w.comps) {
      // הפניות הטריות נשארות באיחור, והוותיקות נחשבות כאילו טופלו אתמול
      const late = queue(w, c.id).filter((i) => i.due < w.day).sort((a, b) => b.due - a.due);
      for (const { p, r } of late.slice(LATE)) {
        Object.assign(p, { handled: w.day - 1, lastContact: w.day - 1, tries: 0, callback: undefined });
        (p.calls ??= []).push(w.day - 1);
        // הערכת מצב נסגרת רק כשנרשמת
        if (r === "level3" || r === "review") p.rev = w.day - 1;
        // מדידה שחסרה לא נסגרת בשיחה. ממלאים אותה, בלי שינוי מהמדידה הקודמת
        if (r === "measure") apply(w, { t: "measure", pid: p.id, a: [...(p.meas.at(-1)?.a ?? [1, 1, 1, 1, 1, 1])] });
      }
    }
  return w;
}
