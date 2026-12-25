// העולם של המסלול המודרך: הסיפור של חיים, בזיכרון בלבד. כל התחלה היא מאפס.
import { useMemo, useSyncExternalStore } from "react";
import { apply, create, type Guide } from "@sal-ishi/practice/story";
import type { Action, World } from "@sal-ishi/engine/types";

let world: World | null = null;
const get = () => (world ??= create());
let version = 0;
const subs = new Set<() => void>();
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
export function act(a: Action | Guide) {
  apply(get(), a);
  emit();
}
/** פעולה של הדוכן על העולם, מתוך practice/booth */
export function edit<X>(f: (w: World) => X): X {
  const r = f(get());
  emit();
  return r;
}
export function reset() {
  world = create();
  emit();
}
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));
export function useWorld(): World {
  useSyncExternalStore(sub, () => version);
  return get();
}
export function useCalc<X>(f: (w: World) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, () => version);
  return useMemo(() => f(get()), [v, ...deps]);
}
