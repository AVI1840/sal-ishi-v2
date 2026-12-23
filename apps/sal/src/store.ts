// מצב אחד לכל התפקידים. בלי שרת נשמרת רק רשימת הפעולות: טעינה מחדש מריצה אותן שוב,
// ולכן ביטול פעולה, איפוס וסנכרון בין חלונות באותו מכשיר הם אותו מנגנון. עם שרת, התמונה מגיעה ממנו.
import { useMemo, useSyncExternalStore } from "react";
import day0 from "virtual:day0";
import { empty, apply } from "@sal-ishi/engine/sim";
import type { Action, World } from "@sal-ishi/engine/types";
import { net, REMOTE, sendRemote } from "./link";

const KEY = "sal-live-4";
const blank = empty(0);
const fresh = (): World => (day0 ? (JSON.parse(day0) as World) : blank);
let world: World = fresh();
let done: Action[] = [];
let version = 0;
const subs = new Set<() => void>();

function read(): Action[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Action[];
  } catch {
    return [];
  }
}
function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    /* אין אחסון: ממשיכים בזיכרון */
  }
}
function replay(xs: Action[]) {
  world = fresh();
  done = [];
  for (const a of xs) {
    try {
      apply(world, a);
      done.push(a);
    } catch {
      break;
    }
  }
}
export const emit = () => {
  version++;
  subs.forEach((f) => f());
};

// כל מכשיר הוא עולם נפרד: מה שאורח אחד עושה לא מגיע לאורח אחר
if (!REMOTE) {
  replay(read());
  addEventListener("storage", (e) => {
    if (e.key === KEY) {
      replay(read());
      emit();
    }
  });
}

export function act(a: Action) {
  if (REMOTE) return sendRemote(a, emit);
  apply(world, a);
  done.push(a);
  write();
  emit();
}
export function undo() {
  let i = done.length - 1;
  while (i >= 0 && done[i]!.t === "view") i--;
  replay(done.slice(0, Math.max(0, i)));
  write();
  emit();
}
export function reset() {
  replay([]);
  write();
  emit();
}
export const history = () => done;
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));
export function useWorld(): World {
  useSyncExternalStore(sub, () => version);
  return REMOTE ? (net.world ?? blank) : world;
}
/** חישוב שמתעדכן רק כשהעולם או התלויות משתנים */
export function useCalc<X>(f: (w: World) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, () => version);
  return useMemo(() => f(REMOTE ? (net.world ?? blank) : world), [v, ...deps]);
}
