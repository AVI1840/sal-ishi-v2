// עולם תרגול שבו "היום" הוא יום הביקור, כדי שתמיד תהיה עבודה להיום.
import type { Policy, World } from "@sal-ishi/engine/types";
import { setEpoch } from "@sal-ishi/engine/util";
import { apply } from "@sal-ishi/engine/world";
import { create, seedPaid } from "./generate";
import { records } from "./records";
import { tidy } from "./tidy";

export function world(now = new Date(), policy?: Partial<Policy>): World {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = new Date(today).getUTCDay();
  const sinceTue = (dow + 5) % 7;
  setEpoch(today - sinceTue * 864e5);
  // בשישי ובשבת אין מפגשים, ולכן מציגים את יום חמישי
  const days = dow === 5 || dow === 6 ? 2 : sinceTue;
  const w = create(policy, undefined, days);
  if (days) apply(w, { t: "tick", days });
  // מכאן והלאה חלים בדיוק הכללים של נתונים אמיתיים
  w.real = true;
  tidy(w);
  records(w);
  seedPaid(w, days);
  return w;
}
