// מסכי המדינה: שלוש לשוניות ו"המספרים המלאים", על מה שהשרת נותן למטה: מצטבר בלבד, בלי אנשים.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { view } from "@sal-ishi/engine/access";
import { goals, headline, places } from "@sal-ishi/engine/goals";
import { needs } from "@sal-ishi/engine/metrics";
import type { World } from "@sal-ishi/engine/types";
import { net } from "../src/link";

vi.stubGlobal("location", { hash: "", search: "" });
vi.stubGlobal("addEventListener", () => {});
const { State } = await import("../src/state/State");

let w: World;
beforeAll(() => {
  const full = world(new Date("2026-12-24T10:00:00"));
  w = view(full, { id: "state", name: "מטה", role: "state" });
  net.world = w;
  net.me = { id: "state", name: "מטה", role: "state" };
}, 60_000);

const show = (v: string) => renderToStaticMarkup(createElement(State, { view: v })).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const text = (v: string) => show(v).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("מסכי המדינה, בלי אנשים", () => {
  it("הדף הראשון: כותרת אמת, שמונה מטרות, ומה להחליט", () => {
    expect(w.people).toHaveLength(0);
    const t = text("");
    expect(t).toContain(headline(w));
    expect(t).toContain("בשביל האנשים");
    expect(t).toContain("בשביל המדינה");
    for (const g of goals(w)) { expect(t).toContain(g.name); expect(t).toContain(g.value); }
    expect(t).toContain("איפה חלש יותר");
    expect(t).toContain("המהלך הבא");
    for (const x of ["היום", "צפוי"]) expect(t).toContain(x);
    for (const x of ["לעומת לפני התוכנית", "לא ירדו", "תפקוד עצמאי", "השתפרו", "ירדו", "בלי קבוצת השוואה"]) expect(t).toContain(x);
    const top = needs(w).filter((n) => n.shift).slice(0, 3);
    expect(top.length).toBeGreaterThan(0);
    for (const n of top) expect(t).toContain(n.title);
  });
  it("הניווט: שלוש לשוניות והמספרים המלאים", () => {
    const h = show("");
    for (const x of ["מטרות התוכנית", "איפה להתמקד", "מה למדנו", "המספרים המלאים"]) expect(h).toContain(`title="${x}"`);
  });
  it("איפה להתמקד: אותן שכונות בארבע עדשות", () => {
    const t = text("places");
    for (const x of ["שימוש", "ליווי", "היצע ובחירה", "תוצאות", "להתמקד כאן", "בתנועה", "צריכים יד", "בהתחלה"]) expect(t).toContain(x);
    for (const p of places(w)) expect(t).toContain(p.name);
  });
  it("מה למדנו: מה מחזיק, ושזה קשר ולא סיבה", () => {
    const t = text("learn");
    for (const x of ["מחזיק הכי טוב", "מחזיק הכי פחות", "קשר, לא סיבה"]) expect(t).toContain(x);
  });
  it("המספרים המלאים: כל מה שהיה, בחמישה חלקים", () => {
    const parts: [string, string][] = [["numbers", "דורש החלטה"], ["now", "ניצול הסל, 12 שבועות"], ["supply", "היצע לפי שכונה ותחום"], ["kpis", "לפי רמת סיעוד"], ["works", "מה מחזיק אנשים לאורך זמן"], ["scale", "מתי מרחיבים, ומה צריך"]]; // "כללים ובקרה" עבר ל"מאחורי הקלעים"
    for (const [v, x] of parts) {
      const t = text(v);
      expect(t, v).toContain(x);
      for (const s of ["תמונת מצב", "היצע וחוסרים", "מדדים", "תוצאות והוגנות", "הרחבה"]) expect(t, v).toContain(s);
    }
  });
});
