// העדפות שהאדם אמר, ושפת השירות. משפיעות על שכבת ההתאמה, לא חוסמות.
import { capOf, slot, tpl } from "./core";
import type { Person, Service, World } from "./types";

export const HERITAGE = "עברית";
/** השפות שמדברים בשירות. בלי ערך: שפת השכונה */
export const langsOf = (w: World, s: Service): string[] => s.langs ?? [w.nbs.find((n) => n.id === s.nb)?.lang ?? HERITAGE];
/** קבוצה עד 16 אנשים, או שירות אישי */
export const cosy = (s: Service) => !["group"].includes(tpl(s).kind) || capOf(s) <= 16;

/** כמה ההעדפות משנות את ההתאמה, ובאילו מילים */
export function prefs(w: World, p: Person, s: Service): { add: number; yes: string[]; no: string[] } {
  const f = p.prefs;
  const yes: string[] = [], no: string[] = [];
  let add = 0;
  const home = !s.hour;
  if (f?.when && !home) {
    const ok = f.when === "am" ? slot(s) < 13 : slot(s) >= 13;
    add += ok ? 0.12 : -0.3;
    (ok ? yes : no).push(ok ? (f.when === "am" ? "בבוקר, כמו שביקשת" : "אחר הצהריים, כמו שביקשת") : f.when === "am" ? "לא בבוקר" : "לא אחר הצהריים");
  }
  if (f?.small && !home) {
    const ok = cosy(s);
    add += ok ? 0.1 : -0.2;
    (ok ? yes : no).push(ok ? "קבוצה קטנה" : "קבוצה גדולה");
  }
  if (p.lang !== HERITAGE && !home && s.langs?.includes(p.lang)) {
    add += 0.12;
    yes.push(`מדברים שם גם ${p.lang}`);
  }
  return { add, yes, no };
}
