// מה שהאזרח מחפש ומה שיש לו השבוע: חיפוש, סינון ושבוע, על נתוני התרגול.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { capOf, person, sessions, svcOf, tpl } from "../src/core";
import { action, market, search, seats, week, type Filter } from "../src/find";
import { swaps } from "../src/fit";
import { CATS } from "../src/data";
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
    // בתוך כל קבוצת פעולה נשמר סדר ההתאמה
    for (const k of new Set(xs.map((m) => action(w, p, m)))) {
      const scores = xs.filter((m) => action(w, p, m) === k).map((m) => m.score);
      expect(scores).toEqual([...scores].sort((a, b) => b - a));
    }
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
  const days = (day: number) => week({ ...w, day }, p);
  const sunday = () => w.day - wd(w.day);
  it("בתחילת השבוע: ראשון עד חמישי", () => {
    for (const today of [0, 1, 2]) {
      const xs = days(sunday() + today);
      expect(xs.map((x) => x.d)).toEqual([0, 1, 2, 3, 4].map((i) => sunday() + i));
      expect(xs.map((x) => x.past)).toEqual([0, 1, 2, 3, 4].map((i) => i < today));
    }
  });
  it("כשנשאר מעט מהשבוע, ובסוף שבוע: מהיום וקדימה, חמישה ימי עבודה", () => {
    const next = (i: number) => sunday() + 7 + i;
    expect(days(sunday() + 3).map((x) => x.d - sunday())).toEqual([3, 4, 7, 8, 9]);
    expect(days(sunday() + 4).map((x) => x.d - sunday())).toEqual([4, 7, 8, 9, 10]);
    for (const today of [5, 6]) expect(days(sunday() + today).map((x) => x.d)).toEqual([0, 1, 2, 3, 4].map(next));
    expect(days(sunday() + 4).every((x) => !x.past)).toBe(true);
  });
  it("יום שעבר: רק מה שקרה, בלי מה להצטרף", () => {
    const e = p.enr.find((v) => v.status === "active" && svcOf(w, v.svc).tpl === "walk")!;
    const s = svcOf(w, e.svc);
    const d = sunday() + s.days[0]!;
    const today = sunday() + 2 > d ? sunday() + 2 : d + 1;
    for (const [kind, result] of [["came", "came"], ["missed", "missed"], ["cancelled", "cancelled"], ["provider", "cancelled"], [null, "unknown"]] as const) {
      const q = { ...p, enr: p.enr.map((v) => (v === e ? { ...v, att: [...v.att.filter((a) => a[0] !== d), ...(kind ? [[d, kind] as [number, typeof kind]] : [])] } : v)) };
      const x = week({ ...w, day: today }, q).find((v) => v.d === d)!;
      expect(x.past).toBe(true);
      expect(x.open).toBe(0);
      expect(x.items.find((v) => v.e.id === e.id)!.result).toBe(result);
    }
    for (const x of week(w, p).filter((v) => !v.past)) for (const v of x.items) if (x.d > w.day) expect(v.result).toBeUndefined();
  });
  it("בכל יום מה שקבוע בו ומה עוד פנוי", () => {
    const xs = week(w, p);
    expect(xs).toHaveLength(5);
    expect(xs.every((x) => wd(x.d) < 5)).toBe(true);
    for (const x of xs) {
      for (const v of x.items) {
        expect(v.s.days).toContain(wd(x.d));
        expect(v.e.start).toBeLessThanOrEqual(x.d);
        if (!x.past) expect(v.off).toBe(!sessions(v.s, x.d, x.d + 1).length || v.e.att.some((a) => a[0] === x.d && (a[1] === "cancelled" || a[1] === "provider")));
      }
      expect(x.items.map((v) => v.s.hour)).toEqual(x.items.map((v) => v.s.hour).sort());
      if (!x.past) expect(x.open).toBe(search(w, p, { day: wd(x.d), open: true }).filter((m) => !m.block).length);
    }
    const walk = p.enr.find((e) => e.status === "active" && svcOf(w, e.svc).tpl === "walk")!;
    expect(xs.filter((x) => x.items.some((v) => v.e.id === walk.id)).map((x) => wd(x.d)).sort()).toEqual(svcOf(w, walk.svc).days);
  });
});

describe("קודם מה שאפשר להצטרף אליו", () => {
  const order = { join: 0, swap: 1, order: 2, wait: 3, no: 4 };
  const pz = () => w.people.filter((q) => q.nb === "pz" && q.goals.length).slice(0, 60);
  it("בכל שורה של תחום קבוצה מלאה באה אחרי מה שאפשר להצטרף אליו עכשיו", () => {
    for (const q of pz())
      for (const r of market(w, q).rows) {
        const xs = r.list.map((m) => order[action(w, q, m)]);
        expect(xs, `${q.id} ${r.cat}`).toEqual([...xs].sort());
      }
  });
  it("כשיש כמה קבוצות מאותו סוג מוצגת זו שאפשר להתחיל בה", () => {
    let many = 0;
    for (const q of pz()) {
      const all = ranked(w, q);
      for (const m of search(w, q)) {
        const same = all.filter((x) => x.s.tpl === m.s.tpl);
        if (same.length > 1) many++;
        expect(order[action(w, q, m)], `${q.id} ${m.s.tpl}`).toBe(Math.min(...same.map((x) => order[action(w, q, x)])));
      }
    }
    expect(many).toBeGreaterThan(0);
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

describe("המדף", () => {
  it("סינון לפי מה שחשוב", () => {
    expect(exact({ goal: "create" }).every((m) => tpl(m.s).goals.includes("create"))).toBe(true);
  });
  it("על הכפתור כתוב מה יקרה", () => {
    for (const m of search(w, p)) {
      const a = action(w, p, m);
      if (!m.block) expect(a).toBe(tpl(m.s).kind === "product" ? "order" : "join");
      else if (swaps(w, p, m.s).length) expect(a).toBe("swap");
      else expect(a).toBe(m.block.code === "full" ? "wait" : "no");
    }
  });
  it("מקומות פנויים רק בקבוצה", () => {
    for (const s of w.services) expect(seats(s)).toBe(["group", "small"].includes(tpl(s).kind) ? Math.max(0, capOf(s) - s.taken) : null);
  });
  it("שלוש נבחרות, ואחריהן שורה לכל תחום שיש בו משהו, בלי לחזור על הנבחרות", () => {
    const m = market(w, p);
    expect(m.picks.length).toBe(3);
    expect(m.picks.map((x) => x.block)).toEqual([null, null, null]);
    const picked = new Set(m.picks.map((x) => x.s.tpl));
    const all = search(w, p);
    expect(m.rows.map((r) => r.cat)).toEqual(Object.keys(CATS).filter((c) => all.some((x) => tpl(x.s).cat === c)));
    for (const r of m.rows) {
      expect(r.n).toBe(all.filter((x) => tpl(x.s).cat === r.cat).length);
      expect(r.list.every((x) => tpl(x.s).cat === r.cat && !picked.has(x.s.tpl))).toBe(true);
      expect(r.list.length).toBeLessThanOrEqual(4);
    }
  });
  it("בתוצאות: קודם מה שאפשר להתחיל, ובסוף מה שאי אפשר", () => {
    const order = { join: 0, swap: 1, order: 2, wait: 3, no: 4 };
    const xs = search(w, p, { cat: "health_function" }).map((m) => order[action(w, p, m)]);
    expect(xs).toEqual([...xs].sort());
  });
});
