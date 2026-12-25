// הדוכן: המבקר ממלא את הסל של חיים, והשבוע הוא התוצאה. הכללים כאן, והמסך רק מציג.
import { beforeAll, describe, expect, it } from "vitest";
import { choose, drop, forMe, ideas, journey, missing, more, shelf, summary } from "@sal-ishi/practice/booth";
import { apply, create, HAIM, slipOf } from "@sal-ishi/practice/story";
import { active, person, svcOf, tpl, wallet } from "../src/core";
import { BARRIERS, GOALS, WALLET } from "../src/data";
import { needs } from "../src/metrics";
import type { BarrierId, GoalId, World } from "../src/types";

const GOALSETS: GoalId[][] = (() => {
  const g = Object.keys(GOALS) as GoalId[];
  return g.flatMap((a, i) => g.slice(i + 1).flatMap((b, j) => g.slice(i + j + 2).map((c) => [a, b, c])));
})();
const MINE: GoalId[] = ["people", "move", "family"];
let start: World;
beforeAll(() => {
  start = create();
  apply(start, { t: "guide", k: "start" });
}, 60_000);
const fresh = (goals = MINE) => {
  const w = structuredClone(start);
  apply(w, { t: "goals", pid: HAIM, goals, barriers: ["digital"], role: "citizen" });
  return w;
};
const card = (w: World, key: string) => shelf(w, person(w, HAIM).goals).find((c) => c.m.s.tpl === key)!;
const take = (w: World, key: string) => choose(w, card(w, key).m.s.id);
const basket = (w: World) => active(person(w, HAIM)).map((e) => svcOf(w, e.svc).tpl);

describe("המדף של הדוכן", () => {
  it("כל סל השירותים בשכונה, כולל מוצרים ואיכות חיים, אחד מכל סוג, ומה שמתאים למטרות ראשון", () => {
    const w = fresh();
    const xs = shelf(w, MINE);
    const all = new Set(w.services.filter((s) => s.nb === "pz" && !s.status).map((s) => s.tpl));
    expect(xs.map((c) => c.m.s.tpl).sort()).toEqual([...all].sort());
    expect(new Set(xs.map((c) => tpl(c.m.s).cat)).size).toBe(6);
    const first = xs.findIndex((c) => !c.fits);
    expect(first).toBeGreaterThan(0);
    expect(xs.slice(first).some((c) => c.fits)).toBe(false);
    for (const c of xs.filter((c) => c.fits)) expect(c.m.why).toContain("חשוב לך");
  });
  it("תחום וחיפוש מסננים, והסל לא משתנה מזה", () => {
    const w = fresh();
    expect(shelf(w, MINE, { cat: "qol" }).every((c) => tpl(c.m.s).cat === "qol")).toBe(true);
    expect(shelf(w, MINE, { q: "לשיר" }).map((c) => c.m.s.tpl)).toContain("choir");
    expect(shelf(w, MINE, { q: "לשיר" }).length).toBeLessThan(5);
  });
});

describe("לפני ואחרי של חיים", () => {
  it("לפני: המדידה בכניסה. היום: מה שבסל ומה שדווח", () => {
    const w = fresh();
    take(w, "walk");
    take(w, "chair");
    const mine = active(person(w, HAIM)).map((e) => svcOf(w, e.svc));
    const days = new Set(mine.flatMap((s) => s.days)).size;
    const times = mine.reduce((a, s) => a + s.days.length, 0);
    expect(journey(w)).toEqual([
      { name: "יציאה מהבית", before: "0 עד 1 ימים בשבוע", now: `${days} ימים בשבוע` },
      { name: "פעילות גופנית", before: "אף פעם", now: `${times} פעמים בשבוע` },
      { name: "מפגשים בקבוצה", before: "אף אחד", now: "עוד לא התחילו" },
    ]);
  });
  it("בסל בלי פעילות שבועית לא כתוב שהוא יוצא", () => {
    const w = fresh();
    take(w, "flowers");
    expect(journey(w).map((r) => r.now)).toEqual(["עוד לא", "עוד לא", "עוד לא התחילו"]);
  });
});

describe("בחירה והסרה", () => {
  it("בחירה נכנסת לסל, הסרה מחזירה את הנקודות, ואפשר לבחור שוב", () => {
    for (const key of ["club", "flowers", "bars"]) {
      const w = fresh();
      const free = wallet(w, person(w, HAIM)).free;
      expect(take(w, key)).toBe(true);
      expect(card(w, key).on).toBeTruthy();
      expect(basket(w)).toEqual([key]);
      drop(w, card(w, key).on!);
      expect(basket(w)).toEqual([]);
      expect(wallet(w, person(w, HAIM)).free).toBe(free);
      expect(card(w, key).no).toBeUndefined();
      expect(w.log.filter((l) => l.pid === HAIM && l.text.includes(tpl(card(w, key).m.s).name))).toEqual([]);
      expect(take(w, key)).toBe(true);
    }
  });
  it("כשאי אפשר כתוב למה, ולא קורה כלום", () => {
    const w = fresh();
    expect(card(w, "balance").no).toBe("הקבוצה מלאה");
    expect(take(w, "balance")).toBe(false);
    expect(card(w, "meal").no).toContain("המלווה");
    expect(basket(w)).toEqual([]);
    // שתי קבוצות באותה שעה: אחרי שנבחרה אחת, על השנייה כתוב למה לא
    const seen = new Set<string>();
    for (const c of shelf(w, MINE)) if (!c.no) choose(w, c.m.s.id);
    for (const c of shelf(w, MINE)) if (c.no) seen.add(c.no);
    expect([...seen].some((t) => t.startsWith("חסרות "))).toBe(true);
    expect(summary(w).used).toBeLessThanOrEqual(WALLET);
    const x = fresh();
    take(x, "phone1");
    expect(shelf(x, MINE).some((c) => c.no?.startsWith("באותה שעה"))).toBe(true);
  });
  it("הסיכום: כמה נבחר, מכמה תחומים וכמה נשאר", () => {
    const w = fresh();
    take(w, "club");
    take(w, "walk");
    take(w, "flowers");
    const s = summary(w);
    expect(s.n).toBe(3);
    expect(s.cats).toBe(3);
    expect(s.used + s.left).toBe(WALLET);
  });
  it("ממשיכים רק עם שתי פעילויות, ואחת מהן מחוץ לבית, ואומרים מה חסר", () => {
    const w = fresh();
    expect(missing(w)).toContain("שתי");
    take(w, "flowers");
    take(w, "support");
    expect(missing(w)).toContain("מחוץ לבית");
    take(w, "club");
    expect(missing(w)).toBeNull();
    drop(w, card(w, "support").on!);
    expect(missing(w)).toContain("עוד פעילות אחת");
  });
  it("סל בלי מקום לעוד פעילות: אומרים להסיר", () => {
    const w = fresh();
    for (const k of ["bars", "chair", "flowers"]) take(w, k);
    expect(missing(w)).toContain("להסיר");
  });
  it("לבחור בשבילי: לכל שלוש מטרות יוצא סל שאפשר להמשיך איתו", () => {
    for (const goals of GOALSETS) {
      const w = fresh(goals);
      take(w, "flowers");
      forMe(w, goals);
      expect(missing(w), goals.join()).toBeNull();
      expect(basket(w), goals.join()).not.toContain("flowers");
    }
  });
});

/** 30 סלים אקראיים עם גרעין קבוע, מהתחלה ועד הסוף */
describe("הסיפור עובד עם כל בחירה", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const some = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const runs = Array.from({ length: 30 }, (_, i) => i);
  it.each(runs)("סל %i", (i) => {
    const goals = GOALSETS[i % GOALSETS.length]!;
    const w = fresh(goals);
    const want = 2 + Math.floor(rnd() * 5);
    for (let k = 0; k < 80 && (basket(w).length < want || missing(w)); k++) {
      const open = shelf(w, goals).filter((c) => !c.on && !c.no);
      // לפעמים מתחרטים, וגם כשאין יותר מקום
      const mine = shelf(w, goals).filter((c) => c.on);
      if (mine.length && (!open.length || rnd() < 0.15 || basket(w).length >= 7)) drop(w, some(mine).on!);
      else choose(w, some(open).m.s.id);
    }
    expect(missing(w), basket(w).join()).toBeNull();
    for (let k = 0; more(w, k); k++) apply(w, { t: "tick", days: 7 });
    apply(w, { t: "guide", k: "slip" });
    const h = person(w, HAIM);
    const bad = slipOf(w, h)!;
    expect(bad, basket(w).join()).toBeDefined();
    expect(bad.att.slice(-2).map((a) => a[1])).toEqual(["missed", "missed"]);
    for (const b of ["fall", "alone", "mood", "hours"] as BarrierId[]) {
      const x = structuredClone(w);
      apply(x, { t: "goals", pid: HAIM, goals, barriers: ["digital", b], role: "citizen", call: true });
      const offers = ideas(x, person(x, HAIM), b);
      expect(offers.length, `${basket(w).join()} ${BARRIERS[b].about}`).toBeGreaterThan(0);
      const pick = some(offers);
      apply(x, { t: "talk", pid: HAIM, note: "", barriers: [b], fixes: pick.fixes, consent: "voice" });
      apply(x, { t: "tick", days: 7 });
      if (b !== "fall") continue;
      const need = needs(x).find((n) => n.key.startsWith("open|pz"))!;
      expect(need).toBeDefined();
      apply(x, { t: "decide", key: need.key, choice: "yes" });
      for (let k = 0; k < 4; k++) apply(x, { t: "tick", days: 7 });
      apply(x, { t: "guide", k: "end" });
    }
  }, 30_000);
});
