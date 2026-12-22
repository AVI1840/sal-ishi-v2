// מצב אחד לכל התפקידים. בלי שרת נשמרת רק רשימת הפעולות: טעינה מחדש מריצה אותן שוב,
// ולכן ביטול פעולה, איפוס וסנכרון בין חלונות ומכשירים הם אותו מנגנון. עם שרת, התמונה מגיעה ממנו.
import { useMemo, useSyncExternalStore } from "react";
import day0 from "virtual:day0";
import { empty, apply } from "./engine/sim";
import type { Action, World } from "./engine/types";
import { net, REMOTE, sendRemote, share, type Shared } from "./link";

const KEY = "sal-live-2";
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

let shared: Shared | null = null;
let ids: string[] = [];
if (!REMOTE) {
  replay(read());
  addEventListener("storage", (e) => {
    if (e.key === KEY && !shared) {
      replay(read());
      emit();
    }
  });
  let first = true;
  void share((xs) => {
    // מה שנעשה במכשיר הזה לפני שהיומן המשותף נפתח, עולה אליו רק אם הוא ריק
    if (first && !xs.length && done.length && shared) { first = false; done.forEach((a, i) => shared!.add(i, a)); return; }
    first = false;
    ids = xs.map((x) => x.id);
    const all = xs.map((x) => x.a);
    const same = (n: number) => all.length >= n && JSON.stringify(all.slice(0, n)) === JSON.stringify(done.slice(0, n));
    if (all.length === done.length && same(done.length)) return;
    // רק נוספו פעולות: ממשיכים מאותה נקודה. אחרת בונים מחדש
    if (all.length > done.length && same(done.length)) for (const a of all.slice(done.length)) { try { apply(world, a); done.push(a); } catch { /* פעולה שכבר לא רלוונטית */ } }
    else replay(all);
    write();
    emit();
  }).then((x) => { shared = x; emit(); });
}
export const isShared = () => !!shared;

export function act(a: Action) {
  if (REMOTE) return sendRemote(a, emit);
  apply(world, a);
  shared?.add(done.length, a);
  done.push(a);
  write();
  emit();
}
export function undo() {
  let i = done.length - 1;
  while (i >= 0 && done[i]!.t === "view") i--;
  shared?.drop(ids.slice(Math.max(0, i)));
  replay(done.slice(0, Math.max(0, i)));
  write();
  emit();
}
export function reset() {
  shared?.drop(ids);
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
