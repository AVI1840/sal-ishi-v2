// ספק וניהול ספקים: התשלום בשלבים, ההשוואה בלי שמות, הצעת קבוצה, וטיפול בספקים.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { may, view, type User } from "../src/access";
import { clean } from "../src/checks";
import { suppliers } from "../src/goals";
import { sugs } from "../src/policy";
import { dayOf, dependency, groupSuppliers, mine, offers, payFlow } from "../src/supplier";
import { ENGINE } from "../src/version";
import { apply } from "../src/world";
import type { Action, World } from "../src/types";
import { monthStart } from "../src/util";

let w: World;
beforeAll(() => {
  w = world(new Date("2026-12-24T10:00:00"));
}, 60_000);
const user = (id: string): User => USERS.find((u) => u.id === id)!;
const ME = "סטודיו תנועה";
const copy = () => structuredClone(w);
const run = (x: World, a: Action, by = "studio") => apply(x, a, { by, engine: ENGINE });
const prev = () => monthStart(monthStart(w.day) - 1);

describe("ספק: היום, התשלום והשוואה", () => {
  it("המפגש הקרוב מתוך הקבוצות שלו", () => {
    const d = dayOf(w, ME, 10);
    expect(d.next!.s.provider).toBe(ME);
    expect(d.next!.day).toBeGreaterThanOrEqual(w.day);
    expect(d.n).toBeGreaterThanOrEqual(0);
  });
  it("ארבעה שלבים בתשלום, ומה מעכב", () => {
    const f = payFlow(w, ME, prev());
    expect(f.steps.map((s) => s.name)).toEqual(["דווח", "נבדק", "אושר", "הועבר"]);
    expect(f.due).toBeGreaterThan(0);
    // שלב לא מסומן לפני השלב שלפניו
    for (let i = 1; i < 4; i++) if (f.steps[i]!.done) expect(f.steps[i - 1]!.done).toBe(true);
    const late = suppliers(w).find((s) => s.pay.gaps > 0)!;
    const g = payFlow(w, late.name, prev());
    expect(g.block).toContain("חסר");
    expect(g.steps[1]!.done).toBe(false);
  });
  it("מול חציון הספקים, בלי שם של ספק אחר", () => {
    const m = mine(w, ME);
    expect(m.compare.map((c) => c.name)).toEqual(["הגעה", "התמדה", "דיווח"]);
    for (const c of m.compare) if (c.median !== null) expect(c.median).toBeLessThanOrEqual(1);
    const t = JSON.stringify(m);
    for (const s of suppliers(w)) if (s.name !== ME) expect(t).not.toContain(s.name);
    expect(m.docs.length).toBeGreaterThan(0);
  });
  it("אותו דבר בדפדפן ובשרת", () => {
    const v = view(w, user("studio"));
    expect(mine(v, ME)).toEqual(mine(w, ME));
    expect(payFlow(v, ME, prev())).toEqual(payFlow(w, ME, prev()));
    expect(offers(v, ME)).toEqual(offers(w, ME));
  });
});

describe("ספק: להציע קבוצה", () => {
  it("נכנס לתור של הרכזת, פעם אחת, ורק בסוג שירות שהוא כבר נותן", () => {
    const x = copy();
    const c = offers(x, ME)[0]!;
    expect(c.sent).toBe(false);
    const a: Action = { t: "suggest", nb: c.nb, name: ME, tpl: c.tpl, note: `מציעים לפתוח קבוצה. ${c.n} ביקשו`, role: "provider" };
    expect(may(x, user("studio"), a)).toBe(true);
    expect(may(x, user("studio"), { ...a, name: "ספק אחר" })).toBe(false);
    expect(may(x, user("studio"), { ...a, tpl: "meal" })).toBe(false);
    expect(may(x, user("studio"), { ...a, role: undefined })).toBe(false);
    run(x, a);
    expect(sugs(x, c.nb).some((s) => s.by === ME && s.tpl === c.tpl)).toBe(true);
    expect(x.log.at(-1)!.role).toBe("provider");
    expect(offers(x, ME).find((y) => y.nb === c.nb && y.tpl === c.tpl)!.sent).toBe(true);
    expect(view(x, user("studio")).ops.sug!.every((s) => s.by === ME)).toBe(true);
  });
});

describe("ניהול ספקים", () => {
  it("ארבע קבוצות לעבודה", () => {
    const xs = suppliers(w);
    const g = groupSuppliers(xs);
    expect(g.all).toEqual(xs);
    expect(g.act.length).toBeGreaterThan(0);
    expect(g.act.every((s) => s.todo.some((t) => t.urgent > 1))).toBe(true);
    expect(g.grow.every((s) => s.todo.some((t) => t.k === "grow"))).toBe(true);
    expect(g.top.some((s) => g.act.includes(s))).toBe(false);
    for (const s of xs) expect(s.list.length).toBe(s.groups);
  });
  it("רכזת רואה רק את השכונה שלה, ובלי סכומים", () => {
    const v = view(w, user("ops-pz"));
    const xs = suppliers(v);
    expect(xs.length).toBeGreaterThan(0);
    for (const s of xs) {
      expect(s.nbs).toEqual(["פסגת זאב"]);
      expect(s.pay.due).toBeNull();
      expect(s.todo.map((t) => t.text).join()).not.toContain("₪");
    }
    expect(dependency(v).map((r) => r.nb)).toEqual(["pz"]);
  });
  it("מפת התלות זהה בדפדפן ובשרת, והמדינה לא מקבלת אנשים", () => {
    const v = view(w, user("state"));
    expect(dependency(v)).toEqual(dependency(w));
    expect(suppliers(v)).toEqual(suppliers(w));
    expect(v.people).toHaveLength(0);
  });
  it("פעולה נרשמת ומופיעה על הדבר שטופל", () => {
    const x = copy();
    const s = suppliers(x).find((y) => y.todo.length)!;
    const t = s.todo[0]!;
    expect(t.sent).toBeUndefined();
    run(x, { t: "nag", key: t.key, who: s.name, text: t.title }, "ops");
    x.agg = undefined;
    expect(suppliers(x).find((y) => y.name === s.name)!.todo[0]!.sent).toBe(x.day);
  });
});

describe("היומן אומר מה נעשה", () => {
  it("תזכורת נשארת תזכורת, ופעולה פנימית נרשמת בשמה ולא נשלחת", () => {
    const x = copy();
    const last = () => x.log.at(-1)!.text;
    run(x, { t: "nag", key: "k", who: ME, text: "חסר דיווח" }, "ops");
    expect(last()).toBe(`תזכורת ל${ME}: חסר דיווח`);
    for (const [did, say] of [["check", "סומן לבדיקה מה לא עובד"], ["talk", "סומן לתיאום שיחת בירור"], ["grow", "סומן להציע קבוצה נוספת"]] as const) {
      const a: Action = { t: "nag", key: `k|${did}`, who: ME, text: "פרטים", did };
      expect(clean(a)).toEqual(a);
      run(x, a, "ops");
      expect(last()).toContain(say);
      expect(last()).toContain(ME);
      expect(last()).not.toContain("תזכורת");
      expect(x.ops.nag[`k|${did}`]).toBe(x.day);
    }
  });
  it("כל פעולה של ניהול ספקים נושאת את השם הנכון", () => {
    const did = { keep: "check", cancel: "talk", grow: "grow" } as Record<string, string>;
    for (const s of suppliers(w)) for (const t of s.todo) expect(t.did).toBe(did[t.k]);
  });
});
