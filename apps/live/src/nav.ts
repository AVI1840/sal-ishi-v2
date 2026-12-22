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
export function go(h: string) {
  set(h);
  try {
    location.hash = h;
  } catch {
    /* המסך כבר התחלף */
  }
}
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useHash = () => useSyncExternalStore(sub, () => cur);
