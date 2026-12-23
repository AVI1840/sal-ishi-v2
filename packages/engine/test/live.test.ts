import { beforeAll, describe, expect, it } from "vitest";
import { active, check, detect, person, svcOf, tpl, wallet } from "../src/core";
import { WALLET } from "../src/data";
import { helpers, options } from "../src/fixes";
import { byNb, cell, change, needs } from "../src/metrics";
import { ranked, recommend } from "../src/match";
import { apply, create, HAIM, RONIT } from "@sal-ishi/practice/sim";
import { waiting } from "../src/rules";
import { flag, queue } from "../src/triage";
import type { Action, World } from "../src/types";

let base = "";
const fresh = (): World => JSON.parse(base) as World;
beforeAll(() => { base = JSON.stringify(create()); }, 20000);

describe("הסל", () => {
  it("אף אחד לא חורג מהסל החודשי, גם אחרי חודש", () => {
    const w = fresh();
    for (const d of [0, 14, 14]) {
      if (d) apply(w, { t: "tick", days: d });
      for (const p of w.people) {
        const x = wallet(w, p);
        expect(x.used).toBeGreaterThanOrEqual(0);
        expect(x.used + x.held).toBeLessThanOrEqual(WALLET);
      }
    }
  });
  it("חוסם הרשמה כפולה, התנגשות וחוסר נקודות", () => {
    const w = fresh();
    const h = person(w, HAIM);
    const club = svcOf(w, active(h)[0]!.svc);
    expect(check(w, h, club)?.code).toBe("same");
    h.led.push([w.day, wallet(w, h).free, "x"]);
    const other = w.services.find((s) => s.nb === "pz" && s.tpl === "bars")!;
    expect(check(w, h, other)?.code).toBe("points");
  });
  it("קבוצה מלאה מכניסה להמתנה ולא לוקחת נקודות", () => {
    const w = fresh();
    const s = w.services.find((x) => x.nb === "pz" && x.tpl === "balance")!;
    const p = w.people.find((q) => check(w, q, s)?.code === "full")!;
    const free = wallet(w, p).free;
    apply(w, { t: "enroll", pid: p.id, svc: s.id, role: "citizen" });
    expect(p.enr.at(-1)!.status).toBe("wait");
    expect(wallet(w, p).free).toBe(free);
  });
  it("ביטול מאוחר נספר רק בשירות אישי", () => {
    const w = fresh();
    const h = person(w, HAIM);
    const used = wallet(w, h).used;
    apply(w, { t: "cancel", pid: HAIM, eid: active(h)[0]!.id, day: 1, role: "citizen" });
    expect(wallet(w, h).used).toBe(used);
  });
});

describe("המקרה של חיים", () => {
  const story = (w: World): Action[] => {
    const h = person(w, HAIM);
    const gym = active(h).find((e) => tpl(svcOf(w, e.svc)).key === "gym")!;
    const out: Action[] = [];
    const go = (a: Action) => { apply(w, a); out.push(a); };
    expect(flag(w, h)!.r).toBe("missed");
    go({ t: "goals", pid: HAIM, goals: h.goals, barriers: ["digital", "fall"], role: "citizen", call: true });
    expect(queue(w, RONIT).some((i) => i.p.id === HAIM && i.r === "callback")).toBe(true);
    const o = options(w, h, gym, ["fall"])[0]!;
    expect(o.s!.tpl).toBe("chair");
    const help = helpers(w, h, o.s!, ["fall", "alone"])[0]!;
    go({ t: "talk", pid: HAIM, note: "", barriers: ["fall", "alone"], fixes: [o.fix, help.fix], consent: "app" });
    expect(flag(w, h)).toBeNull();
    expect(active(h)).toContain(gym);
    go({ t: "answer", pid: HAIM, eid: h.enr.find((e) => e.status === "proposed")!.id, yes: true });
    expect(gym.status).toBe("ended");
    go({ t: "tick", days: 7 });
    expect(active(h).find((e) => e.svc === o.s!.id)!.att.length).toBeGreaterThan(0);
    return out;
  };
  it("עובר מהאזרח למלווה, לאישור ולהגעה", () => { story(fresh()); });
  it("אותן פעולות נותנות תמיד אותו עולם", () => {
    const a = fresh();
    const xs = story(a);
    const b = fresh();
    for (const x of xs) apply(b, x);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it("הצעה בלי תשובה חוזרת למלווה אחרי יומיים", () => {
    const w = fresh();
    const s = recommend(w, person(w, HAIM)).find((m) => !m.block)!.s;
    apply(w, { t: "talk", pid: HAIM, note: "", barriers: [], fixes: [{ k: "add", svc: s.id }], consent: "app" });
    apply(w, { t: "tick", days: 2 });
    expect(flag(w, person(w, HAIM))!.r).toBe("offer");
  });
  it("מה שנדחה לא מוצע שוב", () => {
    const w = fresh();
    const m = recommend(w, person(w, HAIM))[0]!;
    apply(w, { t: "dismiss", pid: HAIM, tpl: m.s.tpl, why: "לא מעניין" });
    expect(ranked(w, person(w, HAIM)).some((x) => x.s.tpl === m.s.tpl)).toBe(false);
  });
});

describe("המטה", () => {
  it("אישור קבוצה פותח אותה אחרי שבועיים ומקצר את התור", () => {
    const w = fresh();
    const n = needs(w).find((x) => x.key === "open|pz|balance")!;
    const before = waiting(w, "pz", "balance");
    apply(w, { t: "decide", key: n.key, choice: "yes" });
    expect(needs(w).some((x) => x.key === n.key)).toBe(false);
    apply(w, { t: "tick", days: 15 });
    expect(waiting(w, "pz", "balance")).toBeLessThan(before);
  });
  it("מלווה נוספת מורידה את העומס", () => {
    const w = fresh();
    const load = () => byNb(w).find((x) => x.id === "bv")!.load;
    const a = load();
    apply(w, { t: "decide", key: "load|bv|", choice: "yes" });
    apply(w, { t: "tick", days: 15 });
    expect(load()).toBeLessThan(a);
  });
  it("קבוצה קטנה לא מוצגת", () => {
    expect(cell(3)).toBe("פחות מ-5");
    expect(cell(5)).toBe("5");
  });
});

it("מזהה קושי מתוך מה שנאמר", () => {
  expect(detect("כמעט החלקתי במדרגות, ומאז לא נעים לי לצאת לבד").sort()).toEqual(["alone", "fall"]);
  expect(detect("הכול בסדר, תודה")).toEqual([]);
});

describe("מדידה", () => {
  it("מדידה חוזרת נרשמת, מופיעה בסיכום ומבטלת את התזכורת", () => {
    const w = fresh();
    const p = w.people.find((x) => flag(w, x)?.r === "measure" && x.meas.length === 1)!;
    const before = change(w).two;
    apply(w, { t: "measure", pid: p.id, a: [3, 3, 3, 3, 3] });
    expect(change(w).two).toBe(before + 1);
    expect(flag(w, p)?.r).not.toBe("measure");
  });
  it("השתפר, נשמר וירד מסתכמים למאה אחוז", () => {
    for (const r of change(fresh()).rows) expect(r.up + r.same + r.down).toBeCloseTo(1);
  });
});

describe("מסלול מודרך", () => {
  it("רץ על אותו מנוע: שבוע חדש, קושי, פתרון, הגעה", () => {
    const w = fresh();
    apply(w, { t: "guide", k: "start" });
    const h = person(w, HAIM);
    expect(active(h)).toHaveLength(0);
    apply(w, { t: "goals", pid: HAIM, goals: ["move"], barriers: ["digital"], role: "citizen" });
    const s = w.services.find((x) => x.nb === "pz" && x.tpl === "gym" && !check(w, h, x))!;
    apply(w, { t: "enroll", pid: HAIM, svc: s.id, role: "citizen" });
    apply(w, { t: "tick", days: 14 });
    apply(w, { t: "guide", k: "slip" });
    expect(active(h)[0]!.att.slice(-2).every((a) => a[1] === "missed")).toBe(true);
    apply(w, { t: "guide", k: "end" });
    expect((w as { guided?: boolean }).guided).toBe(false);
  });
});
