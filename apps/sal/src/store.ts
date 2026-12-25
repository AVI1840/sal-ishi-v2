// התמונה שהמסכים מציגים. מגיעה מהשרת, או מנתוני התרגול שבדפדפן. בשני המצבים זה מה שהתפקיד רשאי לראות.
import { useMemo, useSyncExternalStore } from "react";
import { preview } from "@sal-ishi/engine/offline";
import type { Action, World } from "@sal-ishi/engine/types";
import { today } from "@sal-ishi/engine/util";
import { empty } from "@sal-ishi/engine/world";
import { answer, net, REMOTE, sendRemote, stash } from "./link";

const blank = empty(0);
let version = 0;
const subs = new Set<() => void>();
export const emit = () => {
  version++;
  subs.forEach((f) => f());
};

/** בלי שרת: מי שמבצע את הפעולה. נקבע כשנטענים נתוני התרגול */
let local: ((a: Action, quiet?: boolean) => void) | null = null;
export const attach = (f: (a: Action, quiet?: boolean) => void) => { local = f; };
const commit = (a: Action, quiet = false) => (REMOTE ? sendRemote(a, emit, quiet) : local?.(a, quiet));

/** אפשר לבטל פעולה של מלווה בתוך הזמן הזה, לפני שהיא נרשמת */
export const UNDO_MS = 10_000;
let held: { a: Action; uid: string; timer: ReturnType<typeof setTimeout> } | null = null;
let over: { at: number; w: World } | null = null;
/** מה שעל המסך: עם הפעולה המוחזקת, אם יש */
function shown(): World {
  const w = net.world ?? blank;
  if (!held || !net.me) return w;
  if (over?.at !== version) over = { at: version, w: preview(w, net.me, [held.a], REMOTE && !net.demo ? today() : undefined, net.demo).world };
  return over.w;
}
/** רושם את הפעולה המוחזקת */
export function release() {
  if (!held) return;
  const { a, uid, timer } = held;
  clearTimeout(timer);
  held = null;
  if (net.undo) net.undo = null;
  // ההתחברות פגה בינתיים: נשמרת בתור של מי שעשה אותה, ותישלח כשייכנס שוב
  if (REMOTE && net.me?.id !== uid) stash(uid, a);
  else commit(a, true);
  emit();
}
function cancel() {
  if (!held) return;
  clearTimeout(held.timer);
  held = null;
  answer(true, "בוטל");
  emit();
}
export function act(a: Action) {
  // צפייה בתיק נרשמת מיד, ולא סוגרת את אפשרות הביטול של מה שלפניה
  if (a.t === "view") return commit(a);
  release();
  if (net.me?.role !== "companion" || !net.world) return commit(a);
  const r = preview(net.world, net.me, [a], undefined, net.demo).results[0]!;
  // מה שהמכשיר לא יודע להראות נשלח כרגיל, והתשובה תגיע ממי שרושם
  if (!r.ok) return commit(a);
  held = { a, uid: net.me.id, timer: setTimeout(release, UNDO_MS) };
  answer(true, r.say);
  net.undo = cancel;
  emit();
}
if (typeof addEventListener === "function" && typeof document === "object") {
  addEventListener("pagehide", release);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") release(); });
}

const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));
const get = () => version;
export function useWorld() {
  useSyncExternalStore(sub, get, get);
  return shown();
}
/** חישוב שמתעדכן רק כשהעולם או התלויות משתנים */
export function useCalc<X>(f: (w: ReturnType<typeof useWorld>) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, get, get);
  return useMemo(() => f(shown()), [v, ...deps]);
}
