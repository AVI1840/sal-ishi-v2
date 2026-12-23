import { describe } from "vitest";
import { create } from "@sal-ishi/practice/sim";
import { redo, step, type Event, type Identity } from "../src/step";
import { contract } from "./step.contract";

describe("שלב אחד לכל פעולה: המנוע לבד", () => contract(async () => {
  const day0 = JSON.stringify(create());
  let w = JSON.parse(day0);
  const es: Event[] = [];
  const names = new Map<string, Identity>();
  return {
    act: async (u, a, id) => { const old = es.find((e) => e.id === id); return old ? { ok: true, event: old } : step(w, u, a, id, { who: (x) => names.get(x), record: (e, ids) => { es.push(e); for (const x of ids) names.set(x.ext, x); } }); },
    world: () => w,
    events: async () => es,
    rebuild: async () => { w = JSON.parse(day0); for (const e of es) redo(w, e.action, (x) => names.get(x)); },
  };
}));
