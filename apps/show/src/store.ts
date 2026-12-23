// העולם של המסלול המודרך. קיים רק בזיכרון של הלשונית, ואין לו קשר לנתונים של מסכי העבודה.
import { useMemo, useSyncExternalStore } from "react";
import day0 from "virtual:day0";
import type { World } from "@sal-ishi/engine/types";
import { apply, type Play } from "@sal-ishi/practice/sim";

const fresh = () => JSON.parse(day0) as World;
let world = fresh();
let version = 0;
const subs = new Set<() => void>();
const emit = () => { version++; subs.forEach((f) => f()); };

export function act(a: Play) { apply(world, a); emit(); }
export function reset() { world = fresh(); emit(); }
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export function useWorld(): World {
  useSyncExternalStore(sub, () => version);
  return world;
}
export function useCalc<X>(f: (w: World) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, () => version);
  return useMemo(() => f(world), [v, ...deps]);
}
