// מסך המלווה: מה שמוצג במבט ראשון, ומה שנשאר מאחורי "עוד על".
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { fileStats, focus } from "@sal-ishi/engine/insight";
import type { World } from "@sal-ishi/engine/types";
import { net } from "../src/link";

// המסך נבדק בלי דפדפן: רק מה שהקוד קורא בזמן הטעינה
vi.stubGlobal("location", { hash: "", search: "" });
vi.stubGlobal("addEventListener", () => {});
const { Companion } = await import("../src/companion/Companion");

let w: World;
let comp: string;
beforeAll(() => {
  w = world(new Date("2026-12-24T10:00:00"));
  comp = w.comps.find((c) => c.name === "רונית")!.id;
  net.world = w;
  net.me = { id: "ronit", name: "רונית", role: "companion", comp };
}, 60_000);

const show = (view: string) => renderToStaticMarkup(createElement(Companion, { view })).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** מה שנמצא בתוך "עוד על", ומה שמחוצה לו */
const split = (html: string) => {
  const i = html.indexOf('class="card fold more"');
  expect(i).toBeGreaterThan(0);
  return [html.slice(0, i), html.slice(i)] as const;
};

describe("היום של המלווה", () => {
  it("כותרת עם העבודה של היום, ארבעה מדדים מול יעד וארבעה מיקודים", () => {
    const t = text(show("today"));
    const f = focus(w, comp), s = fileStats(w, comp);
    expect(t).toContain(`בוקר טוב רונית. ${f.today.length} שיחות להיום`);
    for (const x of ["אנשים באחריותך", "ניצול הסל בתיק שלך", "השתפרו מאז הכניסה", "מוכנים לצעד הבא", `${s.better} מתוך ${s.two}`, `היעד ${Math.round(s.target * 100)}%`]) expect(t).toContain(x);
    for (const [name, n] of [["היום", f.today.length], ["לפני שנושרים", f.slip.length], ["מוכנים לצעד הבא", f.ready.length], ["הצלחות", f.wins.length]] as const) expect(t).toContain(`${name} ${n}`);
  });
  it("אדם אחד במרכז: מה קורה, מה כדאי, ארבעה חלקי פרופיל ומה השתנה", () => {
    const first = focus(w, comp).today.find((r) => r.p.goals.length)!.p;
    const [main] = split(show(`today_${first.id}`));
    const t = text(main);
    for (const x of ["מה קורה עכשיו", "מה כדאי לעשות", "מה מניע", "כוחות", "אתגרים", "איך נוח", "הגעות בשבוע, 12 שבועות", "לתעד שיחה", "לקבוע מועד"]) expect(t, x).toContain(x);
    expect(t).toMatch(/לא ענתה|לא ענה/);
    expect(t).toContain("ההחלטה שלך ושל");
  });
  it("כל מה שהיה בתיק נשאר, מאחורי עוד על", () => {
    const [main, more] = split(show("today_pz-000"));
    const name = w.people.find((p) => p.id === "pz-000")!.first;
    expect(text(more)).toContain(`עוד על ${name}`);
    for (const x of ["הסל", "פרטים ואיש קשר", `מתאים ל${name}`, "הליווי וההתקדמות", "מה השתנה", "אישורים ובקשות", "מה קרה עד היום"]) expect(text(more), x).toContain(x);
    expect(text(main)).not.toContain("מה קרה עד היום");
  });
  it("אדם חדש: שיחת היכרות, בלי הצעות", () => {
    const p = w.people.find((x) => x.comp === comp && !x.goals.length);
    if (!p) return;
    const t = text(show(`today_${p.id}`));
    expect(t).toContain("שיחת היכרות");
    expect(t).not.toContain("מה כדאי לעשות");
  });
});
