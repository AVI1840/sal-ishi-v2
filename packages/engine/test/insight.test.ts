// מה שהמלווה רואה: פרופיל, ארבעה מיקודים, מה קורה עכשיו ועד שלוש הצעות.
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { came, compNow, person, svcOf, tpl, wallet } from "../src/core";
import { stageOf, suggestStage } from "../src/care";
import { fileStats, focus, ideas, lately, profile, shift } from "../src/insight";
import { kept } from "../src/match";
import { flag, today } from "../src/triage";
import type { Person, World } from "../src/types";
import { apply } from "../src/world";

let w: World;
let comp: string;
let mine: Person[];
beforeAll(() => {
  w = world(new Date("2026-12-24T10:00:00"));
  comp = w.comps.find((c) => c.name === "רונית")!.id;
  mine = w.people.filter((p) => compNow(w, p) === comp);
}, 60_000);

/** אדם בלי שום עובדה: בלי הרשמות, בלי מדידות ובלי קשיים */
const blank = (): Person => ({ ...structuredClone(person(w, "pz-000")), enr: [], meas: [], barriers: [], prefs: undefined, dismissed: {} });
const enr = (p: Person, key: string, att: ("came" | "missed")[], self = false) => {
  const s = w.services.find((x) => x.nb === p.nb && x.tpl === key)!;
  p.enr.push({ id: `t${key}`, svc: s.id, start: w.day - 100, status: "active", by: self ? "citizen" : "companion", att: att.map((k, i) => [w.day - 7 * (att.length - i), k]), ...(self ? { sel: { by: "self" as const, v: 1, day: w.day - 100 } } : {}) });
};

describe("פרופיל", () => {
  it("מה מניע, לפי הסדר שהאדם אמר", () => {
    const p = person(w, "pz-000");
    expect(profile(w, p).motives.map((m) => m.g)).toEqual(p.goals);
  });
  it("בלי עובדה אין כוח", () => {
    expect(profile(w, blank()).strengths).toEqual([]);
  });
  it("כל כוח מוצג עם העובדה שמוכיחה אותו", () => {
    const p = blank();
    enr(p, "walk", ["came", "came", "came", "came", "missed", "came"], true);
    enr(p, "give", ["came", "came"]);
    p.barriers = [{ id: "fall", since: w.day - 90, solved: w.day - 30 }];
    p.meas = [{ day: w.day - 100, by: "x", a: [1, 1, 1, 3, 1, 1] }];
    const xs = profile(w, p).strengths;
    expect(xs.map((s) => s.name)).toEqual(["התמדה", "התנדבות", "בחירה עצמאית", "התגברות על קושי", "תפקוד עצמאי"]);
    expect(xs.every((s) => s.fact.length > 8)).toBe(true);
    expect(xs[0]!.fact).toContain("5 מתוך 6");
  });
  it("אתגרים: רק קושי פתוח, עם כמה זמן הוא פתוח. ואיך נוח", () => {
    const p = blank();
    p.barriers = [{ id: "fall", since: w.day - 9 }, { id: "far", since: w.day - 40, solved: w.day - 1 }];
    p.prefs = { when: "pm", small: true };
    p.channel = "phone";
    const x = profile(w, p);
    expect(x.challenges).toEqual([{ b: "fall", text: "חשש מנפילה", days: 9 }]);
    expect(x.convenient).toEqual(["אחר הצהריים", "בטלפון", "קבוצה קטנה"]);
  });
});

describe("ארבעה מיקודים", () => {
  it("היום: הפניות של היום, לפי אותו סדר", () => {
    expect(focus(w, comp).today.map((r) => r.p.id)).toEqual(today(w, comp).first.map((i) => i.p.id));
  });
  it("לפני שנושרים: ירידה של 40% ומעלה בארבעה שבועות, ומי שלא כבר בתור", () => {
    const xs = focus(w, comp).slip;
    expect(xs.length).toBeGreaterThan(0);
    for (const { p, line } of xs) {
      const before = came(p, w.day - 56, w.day - 28), now = came(p, w.day - 28, w.day);
      expect(now, p.id).toBeLessThanOrEqual(before * 0.6);
      expect(flag(w, p), p.id).toBeNull();
      expect(line).toContain(String(before));
    }
  });
  it("מוכנים לצעד הבא: ההצעה גבוהה מהשלב שאושר, וצעד אחד בכל פעם", () => {
    const xs = focus(w, comp).ready;
    expect(xs.length).toBeGreaterThan(0);
    for (const { p, line } of xs) {
      const n = stageOf(p)!.n;
      expect(suggestStage(w, p).n).toBeGreaterThan(n);
      expect(line).toBe(`משלב ${n} לשלב ${n + 1}`);
    }
  });
  it("הצלחות: רק מי שנמדד שוב והשתפר", () => {
    const xs = focus(w, comp).wins;
    expect(xs.length).toBeGreaterThan(0);
    for (const { p } of xs) {
      expect(p.meas.length).toBeGreaterThan(1);
      const d = p.meas.at(-1)!.a.map((v, i) => v - p.meas[0]!.a[i]!);
      expect(d.filter((x) => x > 0).length).toBeGreaterThan(d.filter((x) => x < 0).length);
    }
  });
  it("רק האנשים של המלווה", () => {
    const x = focus(w, comp);
    for (const r of [...x.today, ...x.slip, ...x.ready, ...x.wins]) expect(compNow(w, r.p)).toBe(comp);
  });
  it("ארבעה מדדים של התיק", () => {
    const s = fileStats(w, comp);
    expect(s.n).toBe(mine.length);
    expect(s.active).toBe(mine.filter((p) => came(p, w.day - 30, w.day) >= 2).length);
    expect(s.util).toBeGreaterThan(0.2);
    expect(s.util).toBeLessThan(1);
    expect(s.target).toBe(w.rules.target);
    expect(s.two).toBe(mine.filter((p) => p.meas.length > 1).length);
    expect(s.better).toBeLessThanOrEqual(s.two);
    expect(s.ready).toBe(focus(w, comp).ready.length);
  });
});

describe("מה קורה עכשיו ומה השתנה", () => {
  it("לכל שירות הגעות אחרונות ומצב, ו-12 שבועות", () => {
    const p = blank();
    enr(p, "walk", ["came", "came", "came", "came"]);
    enr(p, "club", ["came", "missed", "missed"]);
    const x = lately(w, p);
    expect(x.services.map((s) => s.state)).toEqual(["works", "stuck"]);
    expect(x.services[0]!.last).toEqual(["came", "came", "came", "came"]);
    expect(x.weeks).toHaveLength(12);
    expect(x.weeks.reduce((a, b) => a + b, 0)).toBe(came(p, w.day - 83, w.day + 1));
  });
  it("שש מדידות: בכניסה מול היום", () => {
    const p = blank();
    expect(shift(p)).toEqual([]);
    p.meas = [{ day: 1, by: "x", a: [1, 2, 0, 3, 1, 1] }, { day: 100, by: "x", a: [2, 1, 0, 3, 1, 1] }];
    const x = shift(p);
    expect(x).toHaveLength(6);
    expect(x.map((r) => r.dir).slice(0, 3)).toEqual(["up", "down", "same"]);
  });
});

describe("מה כדאי לעשות", () => {
  const AGENTS = ["התאמה", "מוטיבציה"];
  it("עד שלוש הצעות, וכל אחת: מה, למה, לפי מה ואיזה סוכן", () => {
    let some = 0;
    for (const p of mine.filter((q) => q.goals.length)) {
      const xs = ideas(w, p, flag(w, p));
      expect(xs.length).toBeLessThanOrEqual(3);
      expect(new Set(xs.map((x) => x.id)).size).toBe(xs.length);
      for (const x of xs) {
        expect([x.what, x.why, x.basis].every((s) => s.length > 3), `${p.id} ${x.what}`).toBe(true);
        expect(AGENTS).toContain(x.agent);
      }
      some += xs.length ? 1 : 0;
    }
    expect(some).toBeGreaterThan(mine.length / 2);
  });
  it("כל הצעה היא פעולה שקיימת: אפשר לרשום אותה בתיעוד שיחה", () => {
    const p = person(w, "pz-000");
    for (const x of ideas(w, p, flag(w, p))) {
      const y = structuredClone(w);
      y.real = true;
      apply(y, { t: "talk", pid: p.id, note: "", barriers: x.b ? [x.b] : [], fixes: [x.option.fix], consent: "voice" }, { by: comp });
      const q = person(y, p.id);
      expect(q.enr.length + q.enr.filter((e) => e.reminder || e.buddy || e.escort !== undefined).length + wallet(y, q).held, x.what).toBeGreaterThan(p.enr.length);
    }
  });
  it("כשיש קושי, קודם תמיכה בו והחלפה למה שמחזיק אצל אחרים עם אותו קושי", () => {
    const p = blank();
    p.barriers = [{ id: "alone", since: w.day - 5 }];
    p.goals = ["move"];
    enr(p, "gym", ["came", "missed", "missed"]);
    const xs = ideas(w, p, null);
    expect(xs[0]!.why).toContain("לא נעים לי לצאת לבד");
    expect(xs[0]!.agent).toBe("מוטיבציה");
    const swap = xs.find((x) => x.option.main && x.option.s && x.b === "alone");
    if (swap) {
      const k = kept(w, tpl(swap.option.s!).key, "alone");
      expect(swap.basis).toContain(k.n >= 10 ? String(k.n) : "עוד אין מספיק ניסיון");
    }
  });
  it("לא מציעים מה שלא מחזיק אצל אחרים עם אותו קושי", () => {
    for (const p of mine) for (const x of ideas(w, p, flag(w, p))) {
      if (!x.b || !x.option.s || x.agent !== "התאמה") continue;
      const k = kept(w, tpl(x.option.s).key, x.b);
      if (k.n >= 10) expect(k.kept / k.n, `${p.id} ${x.what}`).toBeGreaterThanOrEqual(0.4);
    }
  });
  it("אין הצעה לרשום לבד: ההצעות לא משנות כלום", () => {
    const before = JSON.stringify(w);
    for (const p of mine.slice(0, 20)) ideas(w, p, flag(w, p));
    expect(JSON.stringify(w)).toBe(before);
    expect(svcOf(w, w.services[0]!.id)).toBeTruthy();
  });
});
