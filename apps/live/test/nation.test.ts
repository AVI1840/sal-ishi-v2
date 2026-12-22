import { describe, expect, it } from "vitest";
import { authsOf, view, wide, type User } from "../src/engine/access";
import { nation } from "../src/engine/nation";
import { apply, create } from "../src/engine/sim";
import type { World } from "../src/engine/types";

/** מחלק עולם אחד לשתי רשויות, כאילו כל אחת ניהלה את עצמה לבד */
const cut = (w: World, ids: string[], on: boolean): World => {
  const ok = (nb: string) => ids.includes(nb) === on;
  return {
    ...structuredClone(w), nbs: w.nbs.filter((n) => ok(n.id)), comps: w.comps.filter((c) => ok(c.nb)), services: w.services.filter((s) => ok(s.nb)), people: w.people.filter((p) => ok(p.nb)), past: (w.past ?? []).filter((p) => ok(p.nb)),
    asked: Object.fromEntries(Object.entries(w.asked).filter(([k]) => ok(k.split("|")[0]!))), decisions: w.decisions.filter((d) => !d.nb || ok(d.nb)),
    ops: { ...w.ops, left: w.ops.left?.filter((x) => ok(x.nb)), req: w.ops.req?.filter((x) => ok(x.nb)) },
  };
};
const state: User = { id: "s", name: "מטה", role: "state" };

describe("חלוקה לפי רשויות", () => {
  it("המדדים הארציים מהחלקים זהים למדדים של מערכת אחת", () => {
    const w = create();
    const one = view(w, state).agg!;
    const two = view(nation([cut(w, ["pz"], true), cut(w, ["pz"], false)]), state).agg!;
    const by = (x: unknown) => (Array.isArray(x) ? [...x].map((r) => JSON.stringify(r)).sort() : x);
    expect(Object.keys(two).sort()).toEqual(Object.keys(one).sort());
    for (const k of Object.keys(one)) expect(by(two[k]), k).toEqual(by(one[k]));
  });
  it("החלטה ארצית שנרשמה בכל רשות מוצגת פעם אחת", () => {
    const w = create();
    const a = cut(w, ["pz"], true), b = cut(w, ["pz"], false);
    for (const x of [a, b]) apply(x, { t: "decide", key: "learn||", choice: "yes" });
    const all = nation([a, b]);
    expect(all.decisions.filter((d) => d.key === "learn||")).toHaveLength(1);
    expect(all.log.filter((l) => l.text.includes("התמדה לפי סוג הקושי"))).toHaveLength(1);
    expect(all.rules.learn).toBe(true);
  });
  it("עובד מקומי בלי שיוך לא נכנס לשום רשות, ותפקיד ארצי בוחר", () => {
    const c: User = { id: "c", name: "", role: "companion", comp: "x" };
    expect(authsOf(c, ["א", "ב"])).toEqual([]);
    expect(authsOf({ ...c, auth: "ב" }, ["א", "ב"])).toEqual(["ב"]);
    expect(authsOf({ id: "h", name: "", role: "ops", hq: true }, ["א", "ב"])).toEqual(["א", "ב"]);
    expect(authsOf({ id: "h", name: "", role: "ops", hq: true, auth: "א" }, ["א", "ב"])).toEqual(["א"]);
    expect(wide({ role: "ops" })).toBe(false);
  });
});
