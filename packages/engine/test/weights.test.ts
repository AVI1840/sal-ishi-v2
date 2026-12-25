// משקלי ההתאמה בנתוני התרגול: מה שחשוב לאדם קודם למניעת הידרדרות. נרשם כגרסת כללים חדשה.
import { beforeAll, describe, expect, it } from "vitest";
import { create } from "@sal-ishi/practice/generate";
import { world } from "@sal-ishi/practice/today";
import { DEFAULT_RULES } from "../src/data";
import { ranked } from "../src/match";
import type { World } from "../src/types";

let made: World;
let fresh: World;
beforeAll(() => {
  fresh = create();
  made = world(new Date("2026-12-24T10:00:00"));
}, 60_000);

describe("משקלי ההתאמה", () => {
  it("בנתוני התרגול: גרסה 2, 30 ל-25, ושורה ביומן ההחלטות", () => {
    expect(made.rules.version).toBe(2);
    expect(made.rules.weights.motivation).toBe(30);
    expect(made.rules.weights.prevention).toBe(25);
    expect(made.log.filter((l) => l.kind === "decision" && l.text === "מה שחשוב לאדם 30%, מניעת הידרדרות 25%")).toHaveLength(1);
  });
  it("ברירת המחדל לא השתנתה", () => {
    expect(fresh.rules.version).toBe(1);
    expect(fresh.rules.weights).toEqual(DEFAULT_RULES.weights);
    expect(DEFAULT_RULES.weights.prevention).toBe(30);
    expect(DEFAULT_RULES.weights.motivation).toBe(25);
  });
  it("מי שהכי חשוב לו ליצור מקבל ציור ראשון", () => {
    // בשכונה שיש בה ציור, לאדם בלי קושי שמונע אותו
    const who = made.people.filter((p) => p.goals[0] === "create" && !p.barriers.some((b) => b.solved === undefined) && !p.enr.some((e) => e.status !== "ended")
      && made.services.some((s) => s.nb === p.nb && s.tpl === "art" && s.status !== "closed"));
    expect(who.length).toBeGreaterThan(0);
    for (const p of who) expect(ranked(made, p)[0]!.s.tpl, p.id).toBe("art");
  });
});
