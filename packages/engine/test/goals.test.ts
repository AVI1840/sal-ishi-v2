// מה שהמדינה וניהול הספקים רואים: מטרות, שכונות, סוכנים וספקים. מצטבר בלבד.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { view } from "../src/access";
import { runs, tpl } from "../src/core";
import { CAT_IDS, SMALL } from "../src/data";
import { agents, chances, goals, headline, learned, places, beforeAfter, single, suppliers, threeNeeds } from "../src/goals";
import { needs } from "../src/metrics";
import type { World } from "../src/types";

let w: World;
beforeAll(() => {
  w = world(new Date("2026-12-24T10:00:00"));
}, 60_000);
const state = () => view(w, { id: "s", name: "מטה", role: "state" });
const copy = () => structuredClone(w);

describe("שמונה מטרות", () => {
  it("ארבע לאנשים וארבע למדינה, ולכל אחת ראיה, איפה חלש ומה המהלך", () => {
    const xs = goals(w);
    expect(xs.map((g) => g.who)).toEqual(["people", "people", "people", "people", "state", "state", "state", "state"]);
    expect(xs.map((g) => g.name)).toEqual(["למנוע הידרדרות", "פחות בדידות", "יותר תנועה", "בחירה ועצמאות", "שוויון", "ערך לכסף", "שוק חזק ומגוון", "מוכנות להרחבה"]);
    for (const g of xs) {
      expect(["measured", "direction", "missing"]).toContain(g.evidence);
      expect([g.value, g.what, g.note, g.weak.title, g.drivers.title, g.next.title, g.next.text].every((s) => s.length > 0), g.name).toBe(true);
      expect(g.weak.bars.length, g.name).toBeGreaterThan(0);
    }
    expect(xs.slice(0, 4).every((g) => g.evidence === "direction")).toBe(true);
    expect(xs[7]!.evidence).toBe("missing");
  });
  it("הכותרת אומרת את האמת: כשהתפקוד לא משתפר היא אומרת כמה שמרו עליו, ולא שהוא משתפר", () => {
    const two = w.people.filter((p) => p.joined <= w.day - 7 && p.meas.length > 1);
    const held = Math.round((100 * two.filter((p) => p.meas.at(-1)!.a[3]! >= p.meas[0]!.a[3]!).length) / two.length);
    expect(headline(w)).toContain(`${held}% שמרו על התפקוד או השתפרו`);
    expect(headline(w)).not.toContain("התפקוד משתפר");
    const y = copy();
    for (const p of y.people) if (p.meas.length > 1) { p.meas[0]!.a[3] = 0; p.meas.at(-1)!.a[3] = 3; }
    expect(headline(y)).toContain("התפקוד משתפר");
    const z = copy();
    for (const p of z.people) p.meas = p.meas.slice(0, 1);
    expect(headline(z)).toContain("עוד אין מספיק מדידות חוזרות");
  });
  it("בשכונה עם מעט מדידות חוזרות לא מוצג שיעור", () => {
    const y = copy();
    let left = SMALL - 1;
    for (const p of y.people) if (p.nb === "bv" && p.meas.length > 1 && left-- <= 0) p.meas = p.meas.slice(0, 1);
    for (const g of goals(y).slice(0, 4)) expect(g.weak.bars.find((b) => b.name === "שכונה ג'")!.v, g.name).toBeNull();
  });
});

describe("לעומת לפני התוכנית", () => {
  const two = () => w.people.filter((p) => p.joined <= w.day - 7 && p.meas.length > 1);
  it("בכל מדד כל מי שנמדד פעמיים נספר פעם אחת: השתפר, נשאר או ירד לעומת הכניסה", () => {
    const d = beforeAfter(w);
    expect(d.n).toBe(two().length);
    expect(d.rows.map((r) => r.key)).toEqual(["self", "move", "out", "people", "alone", "choice"]);
    for (const r of d.rows) {
      expect(r.up! + r.same! + r.down!, r.key).toBeCloseTo(1, 10);
      expect(r.held, r.key).toBeCloseTo(1 - r.down!, 10);
    }
    const self = d.rows[0]!;
    expect(self.down).toBeCloseTo(two().filter((p) => p.meas.at(-1)!.a[3]! < p.meas[0]!.a[3]!).length / two().length, 10);
  });
  it("בלי מספיק מדידות חוזרות, או כשחלק קטן מהסף, לא מוצג שיעור", () => {
    const y = copy();
    for (const p of y.people) p.meas = p.meas.slice(0, 1);
    expect(beforeAfter(y).rows).toEqual([]);
    const z = copy();
    let left = SMALL - 1;
    for (const p of z.people) if (p.meas.length > 1) p.meas.at(-1)!.a[3] = left-- > 0 ? p.meas[0]!.a[3]! - 1 : p.meas[0]!.a[3]!;
    const r = beforeAfter(z).rows[0]!;
    expect([r.up, r.same, r.down, r.held]).toEqual([null, null, null, null]);
  });
});

describe("איפה להתמקד", () => {
  it("אותן שכונות בארבע עדשות, ובכל עדשה לפחות אחת להתמקד בה", () => {
    const xs = places(w);
    expect(xs).toHaveLength(5);
    for (const k of ["use", "load", "supply", "out"] as const) expect(xs.some((x) => x.focus[k]), k).toBe(true);
    for (const x of xs) expect(x.cats.map((c) => c.cat)).toEqual(CAT_IDS);
  });
  it("תא קטן לא מוצג, וגם לא אפשר לחשב אותו", () => {
    const y = copy();
    const ps = y.people.filter((p) => p.nb === "pz" && p.joined > y.day - 35);
    for (const p of ps.slice(SMALL - 2)) p.joined = y.day - 100;
    const x = places(y).find((v) => v.id === "pz")!.field;
    expect(x.start).toBe(1);
    expect([x.moving, x.need]).toContain(null);
  });
});

describe("ספקים", () => {
  it("לכל ספק: הגעה, התמדה, מפגשים, דיווח, מסמכים, תשלום ומה לעשות. בלי ציון אחד", () => {
    const xs = suppliers(w);
    expect(xs.map((s) => s.name).sort()).toEqual([...new Set(w.services.filter((s) => s.status !== "draft" && s.status !== "closed").map((s) => s.provider))].sort());
    for (const s of xs) {
      for (const v of [s.arrival, s.held, s.reporting]) if (v !== null) expect(v).toBeLessThanOrEqual(1);
      expect(["ok", "soon", "bad"]).toContain(s.docs);
      expect(s.pay.due).toBeGreaterThanOrEqual(0);
      expect(Object.keys(s)).not.toContain("score");
    }
    expect(xs.some((s) => s.todo.length)).toBe(true);
  });
  it("תחום ושכונה עם ספק יחיד", () => {
    const xs = single(w);
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) expect(new Set(w.services.filter((s) => s.nb === x.nb && tpl(s).cat === x.cat && runs(w, s)).map((s) => s.provider)).size).toBe(1);
  });
  it("הזדמנויות: בקשות בלי מענה בסוגים שהספק כבר נותן. מספרים בלבד", () => {
    const prov = "סטודיו תנועה";
    const mine = new Set(w.services.filter((s) => s.provider === prov).map((s) => s.tpl));
    const xs = chances(w, prov);
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) {
      expect(mine.has(x.tpl)).toBe(true);
      expect(x.n).toBeGreaterThanOrEqual(SMALL);
      expect(Object.keys(x).sort()).toEqual(["n", "nb", "place", "service", "tpl"]);
    }
    expect(chances(view(w, { id: "p", name: "p", role: "provider", prov }), prov)).toEqual(xs);
  });
});

describe("סוכנים", () => {
  it("חמישה סוכנים ומתזמר, ולכל אחד מה עשה, מה מחכה לאדם ומה אסור לו", () => {
    const x = agents(w);
    expect(x.list.map((a) => a.name)).toEqual(["מיפוי", "עדכון", "התאמה", "מוטיבציה", "מדידה"]);
    for (const a of x.list) expect([a.did, a.waits, a.looks, a.approves, a.forbidden].every((s) => s.length > 3), a.name).toBe(true);
    expect(x.orchestrator.length).toBeGreaterThan(10);
    expect(x.note).toContain("לא מודל שפה");
  });
  it("סוכן לא רושם, לא שולח ולא משלם", () => {
    const before = JSON.stringify(w);
    agents(w);
    goals(w);
    suppliers(w);
    expect(JSON.stringify(w)).toBe(before);
  });
});

describe("מה שהמדינה מקבלת מהשרת", () => {
  it("אותן תשובות, בלי אף אדם", () => {
    const x = state();
    expect(x.people).toEqual([]);
    expect(goals(x)).toEqual(goals(w));
    expect(headline(x)).toBe(headline(w));
    expect(beforeAfter(x)).toEqual(beforeAfter(w));
    expect(places(x)).toEqual(places(w));
    expect(agents(x)).toEqual(agents(w));
    expect(suppliers(x)).toEqual(suppliers(w));
    expect(single(x)).toEqual(single(w));
    expect(learned(x, "fall")).toEqual(learned(w, "fall"));
    const json = JSON.stringify(x);
    for (const p of w.people.slice(0, 50)) expect(json).not.toContain(`"${p.id}"`);
  });
});

describe("ביקוש גדול", () => {
  it("20 בקשות ומעלה מגיעות להחלטה גם כשהתחום עומד במינימום", () => {
    expect(needs(w).some((x) => x.key === "open|bv|chair")).toBe(true);
    for (const [k, v] of Object.entries(w.asked)) {
      const [nb, t] = k.split("|");
      if (v >= 20 && t !== "meal") expect(needs(w).some((x) => x.key === `open|${nb}|${t}`), k).toBe(true);
    }
  });
});

describe("שדה הנקודות: תא מוסתר לא נעלם מהשדה", () => {
  it("מי שלא מפורטים מוצגים יחד, בלי לגלות יותר ממה שכבר ידוע", () => {
    for (const p of places(w)) {
      const shown = Object.values({ m: p.field.moving, n: p.field.need, s: p.field.start }).filter((x): x is number => x !== null && x !== 1).reduce((a, b) => a + b, 0);
      expect(shown + p.rest, p.name).toBe(p.n);
      if (p.rest) expect(p.rest).toBeGreaterThanOrEqual(SMALL);
    }
  });
});

describe("שלוש ההחלטות שבדף הראשון", () => {
  it("קודם אלה שאפשר להראות בהן היום מול צפוי, ולפי הסדר של הרשימה", () => {
    const ns = needs(w);
    const top = threeNeeds(ns);
    expect(top).toHaveLength(Math.min(3, ns.length));
    expect(top).toEqual([...ns.filter((n) => n.shift), ...ns.filter((n) => !n.shift)].slice(0, 3));
    expect(threeNeeds([{ ...ns[0]!, shift: undefined, key: "a" }, { ...ns[0]!, shift: { label: "x", from: 2, to: 1, max: 2 }, key: "b" }]).map((n) => n.key)).toEqual(["b", "a"]);
  });
});

describe("נתוני התרגול בשדה הנקודות", () => {
  it("בשכונה הטובה ביותר יש די אנשים שצריכים יד, ולכן אף תא לא מוסתר", () => {
    const x = places(w).find((p) => p.id === "pz")!;
    expect(x.field.need!).toBeGreaterThanOrEqual(SMALL);
    expect(x.field.moving).not.toBeNull();
    expect(x.rest).toBe(0);
  });
});
