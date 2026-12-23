// חיוב מפגש: מהארנק של האדם, ומה שמשלם עליו תקציב הקהילה.
import { grant, relief } from "./core";
import type { Person, Service, World } from "./types";
import { monthEnd, monthStart } from "./util";

/** חיוב מפגש. בחודש ארוך, שבו המפגש האחרון עובר את הסל, נגבית רק היתרה. מחזיר כמה ירד */
export function charge(w: World, p: Person, day: number, n: number, id: string): number {
  const a = monthStart(day), b = monthEnd(day);
  let used = 0;
  for (let i = p.led.length - 1; i >= 0 && p.led[i]![0] >= a; i--) if (p.led[i]![0] < b) used += p.led[i]![1];
  const x = Math.min(n, grant(w, p, day) - used);
  if (x <= 0) return 0;
  p.led.push([day, x, id]);
  return x;
}
/** ההנחה שאושרה לאדם נרשמת על תקציב הקהילה, כדי שהמפעיל יקבל את המחיר המלא */
export function help(p: Person, s: Service, day: number, id: string): number {
  const n = relief(p, s);
  if (n <= 0) return 0;
  (p.sub ??= []).push([day, n, id]);
  return n;
}
