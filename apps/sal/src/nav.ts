// ניתוב פשוט: המסך נשמר בזיכרון, והכתובת (#) רק משקפת אותו, כדי שהמערכת תעבוד גם במקום שחוסם שינוי כתובת.
import { useSyncExternalStore } from "react";

let cur = location.hash.slice(1);
const subs = new Set<() => void>();
const set = (h: string) => {
  if (h === cur) return;
  cur = h;
  subs.forEach((f) => f());
};
addEventListener("hashchange", () => set(location.hash.slice(1)));
/** בניסיון עם משתתפים כל מסך נשאר בתוך הניסיון, גם כשהקישור הוא הכתובת הרגילה שלו */
let pre = "";
export const within = (p: string) => { pre = p; };
export function go(h: string) {
  if (pre && /^(citizen|companion|manage)-/.test(h)) h = pre + h;
  set(h);
  try {
    location.hash = h;
  } catch {
    /* המסך כבר התחלף */
  }
}
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
const get = () => cur;
export const useHash = () => useSyncExternalStore(sub, get, get);
