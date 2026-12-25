// פתיחת משתמשים מקובץ, מי רשאי לתת קישור אישי, ואילו שפות מוצגות.
import { describe, expect, it } from "vitest";
import { mayInvite, view } from "../src/access";
import { languages } from "../src/languages";
import { checkUsers, userTemplate } from "../src/userfile";
import { mk, USERS } from "./fixture";

const HEAD = "מזהה,שם,תפקיד,מלווה,מפעיל,שכונות,הרשאות";
const check = (lines: string[], existing: Parameters<typeof checkUsers>[2] = [], me = "admin") => checkUsers(mk(), [HEAD, ...lines].join("\n"), existing, me);

describe("קובץ משתמשים", () => {
  it("שורה לכל תפקיד, לפי שמות ולא לפי מזהים פנימיים", () => {
    const r = check(["a@x,דנה,מלווה,מלווה א,,,", "b@x,רון,מפעיל,,מפעיל א,,", "c@x,נועה,ניהול,,,שכונה א,", "d@x,גיל,ניהול,,,,\"בקרה כספית; מנהל משתמשים\"", "e@x,טל,מטה,,,,"]);
    expect(r.missing).toEqual([]);
    expect(r.lines.map((l) => l.why ?? l.state)).toEqual(["new", "new", "new", "new", "new"]);
    expect(r.lines.map((l) => l.row!.scope)).toEqual([{ comp: "c1" }, { prov: "מפעיל א" }, { nbs: ["n1"] }, { fin: true, admin: true }, {}]);
    expect(r.lines.map((l) => l.row!.role)).toEqual(["companion", "provider", "ops", "ops", "state"]);
  });
  it("כל שורה לא תקינה אומרת למה, ולא מפילה את האחרות", () => {
    const r = check([",בלי,מטה,,,,", "a@x,,מטה,,,,", "b@x,ש,אסטרונאוט,,,,", "c@x,ש,מלווה,מישהי,,,", "d@x,ש,מפעיל,,אין כזה,,", "e@x,ש,ניהול,,,שכונה ז,", "f@x,ש,ניהול,,,,קוסם", "g@x,ש,אזרח,,,,", "h@x,ש,מטה,,,,", "h@x,ש,מטה,,,,", "admin,אני,מטה,,,,"]);
    const why = r.lines.map((l) => l.why ?? "");
    for (const [i, word] of ["מזהה", "שם", "תפקיד", "מלווה", "מפעיל", "שכונה", "הרשאה", "קישור אישי"].entries()) expect(why[i], word).toContain(word);
    expect(r.lines.filter((l) => l.row)).toHaveLength(1);
    expect(why[9]).toContain("פעמיים");
    expect(why[10]).toContain("את עצמך");
  });
  it("מי שכבר קיים: בלי שינוי לא נשמר, ועם שינוי מסומן כעדכון", () => {
    const old = [{ id: "a@x", name: "דנה", role: "companion", scope: { comp: "c1" }, active: true }, { id: "b@x", name: "רון", role: "state", scope: {}, active: false }];
    const r = check(["a@x,דנה,מלווה,מלווה א,,,", "b@x,רון,מטה,,,,"], old);
    expect(r.lines.map((l) => l.state)).toEqual(["same", "update"]);
  });
  it("כותרת חסרה נאמרת, והתבנית להורדה נקראת בלי שגיאות", () => {
    expect(checkUsers(mk(), "שם,תפקיד\nא,מטה", [], "x").missing).toEqual(["מזהה"]);
    const r = checkUsers(mk(), userTemplate(mk()), [], "x");
    expect(r.missing).toEqual([]);
    expect(r.lines.filter((l) => l.why)).toEqual([]);
  });
});

describe("קישור אישי ושפות", () => {
  it("קישור נותנים רק המלווה של האדם והרכזת של השכונה", () => {
    const w = mk();
    expect(mayInvite(w, USERS.comp, "p1")).toBe(true);
    expect(mayInvite(w, USERS.coord, "p1")).toBe(true);
    for (const u of ["other", "fin", "prof", "vendor", "citizen", "state"] as const) expect(mayInvite(w, USERS[u], "p1"), u).toBe(false);
    expect(mayInvite(w, USERS.comp, "nope")).toBe(false);
  });
  it("בנתוני אמת מוצגת רק שפה שאושרה, ובהדגמה הכול כטיוטה", () => {
    expect(languages(true)).toEqual([{ id: "he", draft: false }, { id: "ar", draft: true }, { id: "ru", draft: true }]);
    expect(languages(false)).toEqual([{ id: "he", draft: false }]);
    expect(languages(false, ["ar", "xx"])).toEqual([{ id: "he", draft: false }, { id: "ar", draft: false }]);
  });
  it("מנהל משתמשים רואה שכונות, מלוות ומפעילים, בלי אנשים", () => {
    const v = view(mk(), { id: "adm", name: "מנהל", role: "ops", admin: true });
    expect(v.nbs.length).toBe(2);
    expect(v.comps.length).toBe(3);
    expect(v.ops.prov.map((p) => p.name)).toContain("מפעיל א");
    expect(v.people).toEqual([]);
    expect(v.ops.prov.every((p) => !Object.keys(p.docs).length)).toBe(true);
  });
});
