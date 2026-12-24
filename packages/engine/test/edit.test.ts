// המלווה מעדכנת פרטים בזמן השיחה. טלפון, כתובת ואיש קשר לא נכנסים ליומן.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { redo } from "../src/step";
import type { Action, World } from "../src/types";
import { step } from "../src/step";
import { book, mk, USERS, type Uid } from "./fixture";

const edit = (x: Partial<Extract<Action, { t: "edit" }>>): Action => ({ t: "edit", pid: "p2", ...x });
const person = (w: World, id = "p2") => w.people.find((p) => p.id === id)!;
const full: Action = edit({ phone: "052-765 4321", address: "רחוב הגפן 3, דירה 4", contact: { name: "נועה", rel: "בת", phone: "0541112233" }, lang: "רוסית" });
const go = (w: World, a: Action, u: Uid = "comp", b = book()) => ({ r: step(w, USERS[u], a, b.b), ...b });

describe("עריכת פרטי אדם", () => {
  it("המלווה מעדכנת, והמסך מראה את החדש", () => {
    const w = mk();
    const x = go(w, full);
    expect(x.r.ok, x.r.say).toBe(true);
    expect(person(w)).toMatchObject({ phone: "0527654321", address: "רחוב הגפן 3, דירה 4", contact: { name: "נועה", rel: "בת", phone: "0541112233" }, lang: "רוסית" });
    expect(view(w, USERS.comp).people.find((p) => p.id === "p2")!.address).toContain("הגפן");
  });

  it("היומן והתיק לא מכילים את הפרטים", () => {
    const w = mk();
    const { entries } = go(w, full);
    const kept = JSON.stringify([entries, w.log]);
    for (const x of ["0527654321", "הגפן", "נועה", "0541112233"]) expect(kept).not.toContain(x);
    expect(w.log.at(-1)).toMatchObject({ pid: "p2", text: "עודכנו פרטים: טלפון, כתובת, איש קשר, שפה" });
  });

  it("בנייה מחדש מהיומן ומהטבלה הנפרדת נותנת אותו תיק, גם בלי מזהה מקובץ", () => {
    for (const pid of ["p2", "p3"]) {
      const w = mk();
      const b = book();
      go(w, edit({ pid, phone: "0527654321", address: "רחוב הגפן 3" }), "comp", b);
      const again = mk();
      for (const e of b.entries) redo(again, e, b.b.who);
      expect(person(again, pid)).toEqual(person(w, pid));
    }
  });

  it("שם ריק באיש הקשר מסיר אותו", () => {
    const w = mk();
    go(w, full);
    const b = book();
    expect(go(w, edit({ contact: { name: "", rel: "", phone: "" } }), "comp", b).r.ok).toBe(true);
    expect(person(w).contact).toBeUndefined();
  });

  it("טלפון שעודכן ביד מסומן, כדי שקובץ ישן לא ידרוס אותו", () => {
    const w = mk();
    go(w, edit({ phone: "0527654321" }));
    expect(person(w).phoneSet).toBe(w.day);
  });

  it.each<[string, Action, RegExp, Uid?]>([
    ["טלפון קצר", edit({ phone: "12345" }), /טלפון/],
    ["איש קשר בלי שם", edit({ contact: { name: "", rel: "בן", phone: "0541112233" } }), /שם/],
    ["טלפון לא תקין של איש קשר", edit({ contact: { name: "נועה", rel: "בת", phone: "1" } }), /טלפון/],
    ["בלי שום שדה", edit({}), /אין שינוי/],
    ["אותה שפה", edit({ lang: "עברית" }), /אין שינוי/],
    ["רכזת", full, /לא מותרת/, "coord"],
    ["מפעיל", full, /לא מותרת/, "vendor"],
    ["האדם עצמו", full, /לא מותרת/, "citizen"],
  ])("נדחה: %s", (_, a, say, u = "comp") => {
    const w = mk();
    const before = JSON.stringify(w);
    const x = go(w, a, u);
    expect(x.r.ok).toBe(false);
    expect(x.r.say).toMatch(say);
    expect([x.entries.length, JSON.stringify(w)]).toEqual([0, before]);
  });

  it("המפעיל והמטה לא מקבלים כתובת או איש קשר", () => {
    const w = mk();
    go(w, full);
    for (const u of ["vendor", "state", "fin"] as const) {
      const seen = JSON.stringify(view(w, USERS[u]));
      for (const x of ["הגפן", "0541112233"]) expect(seen, u).not.toContain(x);
    }
  });
});
