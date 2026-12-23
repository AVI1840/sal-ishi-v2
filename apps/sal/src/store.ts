// התמונה שהמסכים מציגים. מגיעה מהשרת, או מנתוני התרגול שבדפדפן. בשני המצבים זה מה שהתפקיד רשאי לראות.
import { useMemo, useSyncExternalStore } from "react";
import type { Action } from "@sal-ishi/engine/types";
import { empty } from "@sal-ishi/engine/world";
import { net, REMOTE, sendRemote } from "./link";

const blank = empty(0);
let version = 0;
const subs = new Set<() => void>();
export const emit = () => {
  version++;
  subs.forEach((f) => f());
};

/** בלי שרת: מי שמבצע את הפעולה. נקבע כשנטענים נתוני התרגול */
let local: ((a: Action) => void) | null = null;
export const attach = (f: (a: Action) => void) => { local = f; };
export function act(a: Action) {
  if (REMOTE) return sendRemote(a, emit);
  local?.(a);
}

const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));
export function useWorld() {
  useSyncExternalStore(sub, () => version);
  return net.world ?? blank;
}
/** חישוב שמתעדכן רק כשהעולם או התלויות משתנים */
export function useCalc<X>(f: (w: ReturnType<typeof useWorld>) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, () => version);
  return useMemo(() => f(net.world ?? blank), [v, ...deps]);
}
