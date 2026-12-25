// נתוני התרגול של מסכי העבודה מספרים סיפור: ניצול עולה, פער בין שכונות, ודברים שאפשר להחליט עליהם.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { capOf, person, runs, svcOf, tpl, wallet } from "../src/core";
import { recommend } from "../src/match";
import { byNb, trend } from "../src/metrics";
import { payments } from "../src/ops";
import { fund } from "../src/policy";
import { queue } from "../src/triage";
import type { World } from "../src/types";
import { monthStart } from "../src/util";

const DATES = [...Array.from({ length: 11 }, (_, i) => `2026-12-${20 + i}`), "2027-05-12"];

describe.each(DATES)("ביום %s", (date) => {
  // כל עולם קובע את לוח השנה שלו, ולכן נבנה לפני הבדיקות שלו ולא מראש
  let made: World;
  const w = () => made;
  beforeAll(() => {
    made = world(new Date(`${date}T10:00:00`));
  }, 60_000);

  it("הניצול עולה לאורך 12 שבועות, ונשאר מתחת ליעד", () => {
    const u = trend(w()).map((x) => x.u);
    expect(u).toHaveLength(12);
    expect(u[11]! - u[0]!, u.map((x) => Math.round(x * 100)).join(" ")).toBeGreaterThanOrEqual(0.08);
    expect(u[11]!).toBeGreaterThanOrEqual(0.58);
    expect(u[11]!).toBeLessThanOrEqual(0.68);
    expect(u[11]!).toBeLessThan(w().rules.target);
  });

  it("פסגת זאב הכי גבוהה, תלפיות מזרח הכי נמוכה, ופער של 20 נקודות", () => {
    const xs = [...byNb(w())].sort((a, b) => b.util - a.util);
    expect(xs[0]!.id).toBe("pz");
    expect(xs.at(-1)!.id).toBe("tm");
    expect(xs[0]!.util - xs.at(-1)!.util).toBeGreaterThanOrEqual(0.2);
  });

  it("בחמש הפניות הראשונות של רונית יש לפחות ארבע סיבות", () => {
    const five = queue(w(), "pz-c0").slice(0, 5).map((i) => i.r);
    expect(new Set(five).size, five.join()).toBeGreaterThanOrEqual(4);
  });

  it("בחודש הקודם שלושה מפעילים עם חריג, משלושה סוגים", () => {
    const rows = payments(w(), monthStart(monthStart(w().day) - 1));
    const kinds = rows.flatMap((r) => [r.gaps && "gap", r.asks && "ask", r.held.length && "held", r.excluded && "outside", r.noDocs && "docs"].filter(Boolean).map((k) => [r.prov, k as string] as const));
    expect(new Set(kinds.map(([p]) => p)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(kinds.map(([, k]) => k)).size).toBeGreaterThanOrEqual(3);
  });

  it("תקציב הקהילה בפסגת זאב מנוצל בין 20% ל-80%", () => {
    const f = fund(w(), "pz");
    const used = (f.relief + f.contrib + f.spent) / f.total;
    expect(used).toBeGreaterThanOrEqual(0.2);
    expect(used).toBeLessThanOrEqual(0.8);
  });

  it("ברוב הקבוצות בפסגת זאב יש מקום, ועדיין יש קבוצות מלאות והמתנה", () => {
    const x = w();
    const groups = x.services.filter((s) => s.nb === "pz" && runs(x, s) && ["group", "small"].includes(tpl(s).kind));
    const open = groups.filter((s) => s.taken < capOf(s)).length;
    expect(open / groups.length).toBeGreaterThanOrEqual(0.6);
    expect(groups.length - open).toBeGreaterThan(0);
    const waiting = x.people.flatMap((p) => p.enr).filter((e) => e.status === "wait" && svcOf(x, e.svc).nb === "pz");
    expect(waiting.length).toBeGreaterThan(0);
  });

  it("לאזרח לדוגמה נשארו נקודות, פעילות או שתיים, ושלוש המלצות שאפשר להצטרף אליהן", () => {
    const x = w();
    const p = person(x, "pz-000");
    expect(wallet(x, p).free).toBeGreaterThanOrEqual(250);
    const mine = p.enr.filter((e) => e.status === "active" && tpl(svcOf(x, e.svc)).kind !== "product");
    expect(mine.length).toBeGreaterThanOrEqual(1);
    expect(mine.length).toBeLessThanOrEqual(2);
    const rec = recommend(x, p, 3);
    expect(rec).toHaveLength(3);
    expect(rec.map((m) => m.block?.code ?? "")).toEqual(["", "", ""]);
    expect(rec.filter((m) => tpl(m.s).kind === "product")).toEqual([]);
    expect(new Set(rec.map((m) => tpl(m.s).cat)).size).toBe(3);
  });

  it("החיוב, הנוכחות והמקומות מתאימים זה לזה", () => {
    const x = w();
    const taken = new Map<string, number>();
    for (const p of x.people) {
      expect(wallet(x, p).free).toBeGreaterThanOrEqual(0);
      for (const e of p.enr) if (e.status === "active") taken.set(e.svc, (taken.get(e.svc) ?? 0) + 1);
    }
    for (const s of x.services) expect(taken.get(s.id) ?? 0, s.id).toBeLessThanOrEqual(capOf(s));
  });
});
