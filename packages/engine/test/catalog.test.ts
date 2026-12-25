// סוג שירות חדש נכנס מקובץ, בלי מפתח. קבוצה קיימת לא משתנה כשהקטלוג משתנה.
import { describe, expect, it } from "vitest";
import { catalogFile, checkCatalog, tplBy } from "../src/catalog";
import { check, priceOf, tpl } from "../src/core";
import type { Action, World } from "../src/types";
import { DAY, mk, run, USERS, type Uid } from "./fixture";
import { view } from "../src/access";

const HEAD = "קוד,שם,תחום,סוג,מחיר למפגש,מקומות,מאמץ גופני,תיאור";
const file = (...rows: string[]) => [HEAD, ...rows].join("\n");
const load = (w: World, text: string, u: Uid = "hq") => run(w, u, { t: "catalog", rows: checkCatalog(text).lines.flatMap((l) => (l.ok ? [l.ok] : [])) });
const open = (w: World, code: string) => run(w, "coord", { t: "svcadd", nb: "n1", tpl: `c-${code}`, provider: "מפעיל א", days: [1], hour: "10:00", place: "מתנ״ס", walk: 5, cap: 10, start: DAY });

describe("קטלוג מקובץ", () => {
  it("שורות תקינות ושגיאות מוסברות", () => {
    const f = checkCatalog(file("P1,פילאטיס,בריאות ותפקוד,קבוצה,40,15,כן,תרגול", "P1,שוב,חוסן,קבוצה,10,10,,", "P2,בלי מחיר,חוסן,קבוצה,,10,,", "P3,x,אין כזה,משהו,-5,0,,"));
    expect(f.lines.map((l) => !!l.ok)).toEqual([true, false, false, false]);
    expect(f.lines.map((l) => l.errs.join(". "))).toEqual(["", expect.stringMatching(/פעמיים/), expect.stringMatching(/מחיר/), expect.stringMatching(/תחום.*סוג.*מחיר.*מקומות/)]);
  });

  it("שירות חדש: אפשר לפתוח ממנו קבוצה, והמחיר והקיבולת מהקובץ", () => {
    const w = mk();
    expect(load(w, file("P1,פילאטיס,בריאות ותפקוד,קבוצה,40,15,כן,")).r.ok).toBe(true);
    expect(tplBy(w, "c-P1")).toMatchObject({ name: "פילאטיס", price: 40, cap: 15, cat: "health_function", kind: "group" });
    expect(open(w, "P1").r.ok).toBe(true);
    const s = w.services.at(-1)!;
    expect([tpl(s).name, priceOf(s)]).toEqual(["פילאטיס", 40]);
    expect(view(w, USERS.vendor).services.some((x) => x.own?.name === "פילאטיס")).toBe(true);
  });

  it("עדכון בקטלוג לא משנה קבוצה שכבר פתוחה", () => {
    const w = mk();
    load(w, file("P1,פילאטיס,בריאות ותפקוד,קבוצה,40,15,כן,"));
    open(w, "P1");
    load(w, file("P1,פילאטיס מחודש,בריאות ותפקוד,קבוצה,90,8,כן,"));
    const s = w.services.at(-1)!;
    expect([tpl(s).name, priceOf(s)]).toEqual(["פילאטיס", 40]);
    expect(tplBy(w, "c-P1")!.price).toBe(90);
    expect(w.catalog).toHaveLength(1);
  });

  it("פעילות גופנית חדשה לא מוצעת כשיש בירור בטיחות פתוח", () => {
    for (const [body, code] of [["כן", "safe"], ["", "safe"], ["לא", undefined]] as const) {
      const w = mk();
      load(w, file(`P1,פעילות,בריאות ותפקוד,קבוצה,40,15,${body},`));
      open(w, "P1");
      const p = w.people[2]!;
      p.limit = { st: "ask" } as never;
      expect(check(w, p, w.services.at(-1)!)?.code === "safe" ? "safe" : undefined, body).toBe(code);
    }
  });

  it("רק המטה מעדכן את הקטלוג", () => {
    for (const u of ["coord", "comp", "vendor", "fin"] as const) expect(load(mk(), file("P1,פילאטיס,חוסן,קבוצה,40,15,,"), u).r.ok, u).toBe(false);
  });

  it("הקובץ לדוגמה מכיל את כל סוגי השירות מהקטלוג המשותף, בלי מחיר", () => {
    const f = checkCatalog(catalogFile());
    expect(f.lines).toHaveLength(57);
    expect(f.lines.every((l) => l.errs.length === 1 && /מחיר/.test(l.errs[0]!))).toBe(true);
  });

  it("בלי מחיר לאף שורה אין מה לקלוט", () => {
    const x = run(mk(), "hq", { t: "catalog", rows: [] } as Action);
    expect(x.r.ok).toBe(false);
  });
});

describe("מוצרים בשכונה חדשה", () => {
  it("כל סוג מוצר מובנה אפשר להוסיף, בלי יום ושעה", () => {
    for (const key of ["bars", "watch", "aids"]) {
      const w = mk();
      const n = w.services.length;
      const x = run(w, "coord", { t: "svcadd", nb: "n1", tpl: key, provider: "מפעיל א", days: [], hour: "", place: "אצלך בבית", walk: 0, cap: tplBy(w, key)!.cap, start: DAY });
      expect([x.r.ok, w.services.length - n], key).toEqual([true, 1]);
    }
  });
});
