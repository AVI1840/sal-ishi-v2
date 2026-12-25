// עולם תרגול שבו "היום" הוא יום הביקור, כדי שתמיד תהיה עבודה להיום.
import type { Policy, World } from "@sal-ishi/engine/types";
import { beforeAfter } from "@sal-ishi/engine/goals";
import { EPOCH, setEpoch } from "@sal-ishi/engine/util";
import { apply } from "@sal-ishi/engine/world";
import { create, seedPaid } from "./generate";
import { records } from "./records";
import { drift, quiet, scene } from "./scene";
import { shaped, STORY } from "./shape";
import { untold } from "./simulate";
import { tidy } from "./tidy";

export function world(now = new Date(), policy?: Partial<Policy>): World {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = new Date(today).getUTCDay();
  const sinceTue = (dow + 5) % 7;
  setEpoch(today - sinceTue * 864e5);
  // בשישי ובשבת אין מפגשים, ולכן מציגים את יום חמישי
  const days = dow === 5 || dow === 6 ? 2 : sinceTue;
  // הצורה עוברת לסימולציה רק כאן
  const w = shaped(STORY, () => {
    const x = create(policy, undefined, days);
    if (days) apply(x, { t: "tick", days });
    return x;
  });
  // מכאן והלאה חלים בדיוק הכללים של נתונים אמיתיים
  w.real = true;
  tidy(w);
  drift(w);
  quiet(w);
  records(w);
  seedPaid(w, days, scene(w));
  return w;
}

/** תוצאות התוכנית כולה, מאותם נתונים שמסך המדינה מציג. לא משנה את התאריך של מי שקורא */
export function results(now = new Date()) {
  const was = EPOCH;
  try {
    return untold(() => beforeAfter(world(now)));
  } finally {
    setEpoch(was);
  }
}
