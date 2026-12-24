// מה שהאזרח מחפש ומה שיש לו השבוע: חיפוש, סינון ושבוע, על נתוני התרגול.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { capOf, person, sessions, svcOf, tpl } from "../src/core";
import { search, week, type Filter } from "../src/find";
import { match, ranked } from "../src/match";
import type { Person, World } from "../src/types";
import { wd } from "../src/util";

let w: World;
let p: Person;
beforeAll(() => {
  w = world(new Date("2026-12-23T10:00:00"));
  p = person(w, "pz-000");
}, 60_000);

const keys = (f: Filter) => search(w, p, f).map((m) => m.s.tpl);
const exact = (f: Filter) => {
  const xs = search(w, p, f);
  expect(xs.close, JSON.stringify(f)).toBeFalsy();
  return xs;
};

describe("חיפוש", () => {
  it("בלי סינון: כל סוג שירות פעם אחת, לפי סדר ההתאמה", () => {
    const xs = search(w, p);
    expect(new Set(xs.map((m) => m.s.tpl)).size).toBe(xs.length);
    expect(xs.map((m) => m.s.tpl).sort()).toEqual([...new Set(ranked(w, p).map((m) => m.s.tpl))].sort());
    expect(xs.map((m) => m.score)).toEqual([...xs.map((m) => m.score)].sort((a, b) => b - a));
  });
  it("לשיר מחזיר מקהלה, ולא שירות", () => {
    expect(exact({ q: "לשיר" }).map((m) => m.s.tpl)).toEqual(["choir"]);
  });
  it("מילים שאנשים משתמשים בהן", () => {
    expect(keys({ q: "נכדים" })).toContain("phone1");
    expect(exact({ q: "נכדים" }).every((m) => tpl(m.s).cat === "digital")).toBe(true);
    expect(keys({ q: "ליפול" })).toContain("balance");
    expect(keys({ q: "חברים" })).toContain("club");
  });
  it("אותיות שימוש, תחילת מילה, וכמה מילים יחד", () => {
    for (const q of ["ובמקהלה", "מקהל", "שירה במקהלה"]) expect(exact({ q }).map((m) => m.s.tpl), q).toEqual(["choir"]);
  });
  it("טעות של אות אחת, במילים של ארבע אותיות ומעלה", () => {
    for (const q of ["מקהלא", "מקלה", "זכרון"]) expect(exact({ q }).length, q).toBeGreaterThan(0);
    expect(keys({ q: "מקהלא" })).toEqual(["choir"]);
  });
  it("כשאין תוצאה מוצעת הצעה קרובה, ולא מסך ריק", () => {
    for (const f of [{ q: "צלילה" }, { q: "לשיר", home: true }] as Filter[]) {
      const xs = search(w, p, f);
      expect(xs.close, JSON.stringify(f)).toBe(true);
      expect(xs.length).toBeGreaterThan(0);
    }
    expect(search(w, p, { q: "לשיר", home: true }).map((m) => m.s.tpl)).toEqual(["choir"]);
  });
  it("סינון: תחום, יום, קרוב, בלי לצאת, בבוקר ויש מקום", () => {
    expect(exact({ cat: "digital" }).every((m) => tpl(m.s).cat === "digital")).toBe(true);
    expect(exact({ day: 2 }).every((m) => m.s.days.includes(2))).toBe(true);
    expect(exact({ near: true }).every((m) => m.s.walk <= 7)).toBe(true);
    expect(exact({ home: true }).every((m) => m.s.walk === 0 && ["home", "remote", "product"].includes(tpl(m.s).kind))).toBe(true);
    expect(exact({ am: true }).every((m) => m.s.hour !== "" && m.s.hour < "12:00")).toBe(true);
    expect(exact({ open: true }).every((m) => m.s.taken < capOf(m.s) && m.block?.code !== "full")).toBe(true);
    expect(exact({ day: 1, am: true }).every((m) => m.s.days.includes(1) && m.s.hour < "12:00")).toBe(true);
  });
});

describe("השבוע שלי", () => {
  it("ראשון עד חמישי, ובכל יום מה שקבוע בו ומה עוד פנוי", () => {
    const xs = week(w, p);
    expect(xs.map((x) => wd(x.d))).toEqual([0, 1, 2, 3, 4]);
    expect(xs.some((x) => x.d === w.day)).toBe(true);
    for (const x of xs) {
      for (const v of x.items) {
        expect(v.s.days).toContain(wd(x.d));
        expect(v.off).toBe(!sessions(v.s, x.d, x.d + 1).length || v.e.att.some((a) => a[0] === x.d && (a[1] === "cancelled" || a[1] === "provider")));
      }
      expect(x.items.map((v) => v.s.hour)).toEqual(x.items.map((v) => v.s.hour).sort());
      expect(x.open).toBe(search(w, p, { day: wd(x.d), open: true }).filter((m) => !m.block).length);
    }
    const walk = p.enr.find((e) => e.status === "active" && svcOf(w, e.svc).tpl === "walk")!;
    expect(xs.filter((x) => x.items.some((v) => v.e.id === walk.id)).map((x) => wd(x.d))).toEqual(svcOf(w, walk.svc).days);
  });
  it("בשישי ובשבת מוצג השבוע הבא", () => {
    const x = week({ ...w, day: w.day + ((5 - wd(w.day) + 7) % 7) }, p);
    expect(x[0]!.d).toBeGreaterThan(w.day);
  });
});

describe("למה זה מתאים", () => {
  it("לא צריך לצאת מהבית: רק כשבאמת לא יוצאים", () => {
    const of = (key: string) => match(w, p, w.services.find((s) => s.nb === "pz" && s.tpl === key)!);
    expect(of("cafe").why).not.toContain("לא צריך לצאת מהבית");
    expect(of("cafe").layers.find((l) => l.id === "proximity")!.text).toBe("6 דקות הליכה");
    expect(of("support").why).toContain("לא צריך לצאת מהבית");
    // הציון לא משתנה: מוצר בלי מפגשים נשאר קרוב
    expect(of("cafe").layers.find((l) => l.id === "proximity")!.score).toBe(1);
  });
});
