// מסך הספק ומסך ניהול הספקים: מה רואים, ומה פתוח לכל תפקיד.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { view } from "@sal-ishi/engine/access";
import { suppliers } from "@sal-ishi/engine/goals";
import { offers } from "@sal-ishi/engine/supplier";
import type { World } from "@sal-ishi/engine/types";
import { net } from "../src/link";

vi.stubGlobal("location", { hash: "", search: "" });
vi.stubGlobal("addEventListener", () => {});
const { Provider } = await import("../src/provider/Provider");

let full: World;
beforeAll(() => {
  full = world(new Date("2026-12-24T10:00:00"));
}, 60_000);
const as = (id: string) => {
  const u = USERS.find((x) => x.id === id)!;
  net.world = view(full, u);
  net.me = u;
  return net.world;
};
const show = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const text = (el: Parameters<typeof renderToStaticMarkup>[0]) => show(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("ספק", () => {
  it("היום: ברכה, המפגש הקרוב, תשלום בארבעה שלבים, קבוצות, הזדמנויות, השוואה ומסמכים", () => {
    const w = as("studio");
    const t = text(createElement(Provider, { view: "today" }));
    for (const x of ["קבוצות היום", "דווח", "נבדק", "אושר", "הועבר", "הקבוצות שלך", "הזדמנויות", "איך זה עובד אצלך", "חציון", "מסמכים"]) expect(t, x).toContain(x);
    for (const o of offers(w, "סטודיו תנועה").slice(0, 1)) { expect(t).toContain(o.place); expect(t).toContain("להציע קבוצה"); }
    for (const s of suppliers(full)) if (s.name !== "סטודיו תנועה") expect(t).not.toContain(s.name);
  });
  it("רישום הנוכחות נשאר כמו שהיה: אף אחד לא מסומן מראש", () => {
    as("studio");
    const h = show(createElement(Provider, { view: "today" }));
    expect(h).toContain('class="col att"');
    expect(h).not.toMatch(/role="checkbox" aria-checked="true"/);
  });
});

