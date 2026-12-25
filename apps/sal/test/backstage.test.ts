// מסך "מאחורי הקלעים": ארבע לשוניות, מי רשאי לשנות, ושום יכולת של "כללים ובקרה" לא אבדה.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { view } from "@sal-ishi/engine/access";
import { LIMITS, probe } from "@sal-ishi/engine/backstage";
import { ENGINE } from "@sal-ishi/engine/version";
import { apply } from "@sal-ishi/engine/world";
import type { World } from "@sal-ishi/engine/types";
import { net } from "../src/link";

vi.stubGlobal("location", { hash: "", search: "" });
vi.stubGlobal("addEventListener", () => {});
const { Manage } = await import("../src/manage/Manage");
const { State } = await import("../src/state/State");

let full: World;
beforeAll(() => {
  full = world(new Date("2026-12-24T10:00:00"));
}, 60_000);
const as = (id: string, w = full) => {
  const u = USERS.find((x) => x.id === id)!;
  net.world = view(w, u);
  net.me = u;
};
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => html(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const state = (v: string) => text(createElement(State, { view: v }));

describe("מאחורי הקלעים", () => {
  it("הסוכנים: חמישה, סבב, ומתגים למטה", () => {
    as("state");
    const t = state("back");
    for (const x of ["הסוכנים", "האלגוריתם", "ההגדרות", "גבולות ואחריות", "מיפוי", "עדכון", "התאמה", "מוטיבציה", "מדידה", "המתזמר", "להפעיל סבב", "מי מחליט"]) expect(t, x).toContain(x);
    expect(html(createElement(State, { view: "back" })).match(/role="switch"/g)).toHaveLength(5);
  });
  it("סוכן כבוי, ומי שלא קיבל ממנו נתונים", () => {
    const x = structuredClone(full);
    apply(x, { t: "rules", rules: { off: ["match"] }, label: "כיבוי" }, { by: "state", engine: ENGINE });
    as("state", x);
    const t = state("back");
    expect(t).toContain("כבוי");
    expect(t).toContain("לא קיבל נתונים מסוכן התאמה");
  });
  it("האלגוריתם: שלוש דמויות, חמשת השיקולים ומה סונן", () => {
    as("state");
    const t = state("back_algo");
    for (const p of probe(full)) expect(t).toContain(p.name);
    for (const x of ["מניעת הידרדרות", "מה חשוב לאדם", "התאמה לקשיים", "ניסיון של אחרים", "קרבה", "סוננו לפני הדירוג", "ניסוי"]) expect(t, x).toContain(x);
  });
  it("רק שלוש ההצעות פתוחות, פס אחד לכל אחת, והשאר סגור", () => {
    as("state");
    const h = html(createElement(State, { view: "back_algo" }));
    expect(h.match(/class="stackbar"/g)).toHaveLength(3);
    expect(h).toContain("שלא הוצעו");
    expect(h).not.toContain("<details open");
    expect(h.split(">למה<")).toHaveLength(4);
    expect(h).not.toMatch(/דמות [אבג]/);
    for (const p of probe(full)) expect(p.name).toMatch(/(אישה בת|גבר בן) \d+/);
  });
  it("ההגדרות: כל מה שהיה ב'כללים ובקרה', והנתיב הישן עובד", () => {
    as("state");
    for (const v of ["back_set", "rules"]) {
      const t = state(v);
      for (const x of ["כללים ובקרה", "ספים", "מה משפיע על הדירוג", "לדרג לפי התמדה", "ערכים שהמדינה קובעת לפני הפעלה", "יומן החלטות", "מי רואה מה", "גרסאות קודמות", "הסוכנים"]) expect(t, `${v} ${x}`).toContain(x);
    }
    expect(state("back_set")).toContain("לחזור לגרסה 1");
  });
  it("גבולות ואחריות: כל השורות", () => {
    as("state");
    const t = state("back_limits");
    for (const l of LIMITS) expect(t).toContain(l.text);
  });
  it("ניהול ארצי: אותו מסך לקריאה בלבד. רכזת לא רואה אותו", () => {
    as("ops");
    for (const v of ["back", "back_set"]) {
      const h = html(createElement(Manage, { view: v }));
      expect(h).toContain("מאחורי הקלעים");
      expect(h).not.toContain('role="switch"');
      expect(h).not.toContain("לחזור לגרסה");
      expect(h).not.toContain("לשמור");
    }
    as("ops-pz");
    expect(text(createElement(Manage, { view: "back" }))).not.toContain("מאחורי הקלעים");
  });
});
