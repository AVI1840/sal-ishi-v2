// שדה הנקודות ולפני ואחרי של החלטה. המטה מקבל מספרים בלבד.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { view } from "../src/access";
import { util30 } from "../src/core";
import { SMALL, T } from "../src/data";
import { byNb, field, needs } from "../src/metrics";
import type { World } from "../src/types";
import { waiting } from "../src/world";
import { mk } from "./fixture";
import { USERS } from "./fixture";

let w: World;
beforeAll(() => {
  w = world(new Date("2026-12-23T10:00:00"));
}, 60_000);

describe("שדה הנקודות", () => {
  it("בתנועה, צריכים יד ובהתחלה: יחד כל המשתתפים בשכונה", () => {
    const xs = field(w);
    expect(xs.map((x) => x.id)).toEqual(byNb(w).map((x) => x.id));
    for (const x of xs) {
      const ps = w.people.filter((p) => p.nb === x.id && p.joined <= w.day);
      const old = ps.filter((p) => w.day - p.joined >= 35);
      expect(x.start).toBe(ps.length - old.length);
      expect(x.need).toBe(old.filter((p) => util30(w, p) < w.rules.redFlag).length);
      expect(x.moving! + x.need! + x.start!).toBe(ps.length);
    }
  });
  it("המטה מקבל אותו בלי אנשים", () => {
    const v = view(w, { id: "state", name: "מטה", role: "state" });
    expect(v.people).toEqual([]);
    expect(field(v)).toHaveLength(field(w).length);
    for (const x of field(v)) expect(Object.keys(x).sort()).toEqual(["id", "moving", "name", "need", "start"]);
  });
  it("תא קטן מוסתר, ותא נוסף מוסתר כדי שאי אפשר לחשב אותו מהסכום", () => {
    const s = mk();
    // שכונה אחת: 2 בהתחלה, וכל השאר ותיקים
    const base = s.people.find((p) => p.nb === "n1")!;
    s.people = Array.from({ length: 30 }, (_, i) => ({ ...base, id: `x${i}`, joined: i < 2 ? s.day - 3 : s.day - 60, led: i < 20 ? [[s.day - 1, 400, "e"] as [number, number, string]] : [] }));
    const [full] = field(s);
    expect([full!.moving, full!.need, full!.start]).toEqual([18, 10, 2]);
    const [x] = field(view(s, USERS.state));
    expect(x!.start).toBeLessThan(SMALL);
    expect(x!.start).toBe(1);
    expect([x!.moving, x!.need].filter((n) => n === null)).toHaveLength(1);
  });
});

describe("לפני ואחרי צפוי", () => {
  it("מלווה נוספת: אנשים למלווה", () => {
    const n = needs(w).find((x) => x.key.startsWith("load|bv"))!;
    const load = byNb(w).find((x) => x.id === "bv")!.load;
    const cs = w.comps.filter((c) => c.nb === "bv").length;
    const to = Math.round((w.people.filter((p) => p.nb === "bv" && p.joined <= w.day).length) / (cs + 1));
    expect(n.shift).toMatchObject({ label: "אנשים למלווה", from: load });
    expect(Math.abs(n.shift!.to - to)).toBeLessThanOrEqual(1);
    expect(n.shift!.max).toBeGreaterThanOrEqual(load);
  });
  it("קבוצה חדשה: מי שנשאר בלי מענה, ולא אפס אוטומטי", () => {
    const x = { ...w, asked: { ...w.asked, "bh|phoneg": T.phoneg!.cap + 25 } };
    const n = needs(x).find((y) => y.key === "open|bh|phoneg")!;
    const from = waiting(x, "bh", "phoneg") + x.asked["bh|phoneg"]!;
    expect(n.shift).toEqual({ label: "בלי מענה", from, to: from - T.phoneg!.cap, max: from });
  });
});
