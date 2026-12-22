import { beforeAll, describe, expect, it } from "vitest";
import { active, compNow, recorded, tpl, wallet } from "../src/engine/core";
import { WALLET } from "../src/engine/data";
import { checkFile, parse, sample } from "../src/engine/intake";
import { byNb } from "../src/engine/metrics";
import { gaps, gates, jobs, payBlock, payments, provOf, ready, spread, team, unassigned } from "../src/engine/ops";
import { csv, REPORTS } from "../src/engine/reports";
import { apply, create, RONIT } from "../src/engine/sim";
import { flag, queue } from "../src/engine/triage";
import type { World } from "../src/engine/types";
import { monthStart } from "../src/engine/util";

let base = "";
const fresh = (): World => JSON.parse(base) as World;
beforeAll(() => { base = JSON.stringify(create()); }, 20000);
const prev = (w: World) => monthStart(monthStart(w.day) - 1);

describe("קליטה", () => {
  it("כל טעות בקובץ נעצרת עם הסבר, והשאר נקלט פעם אחת", () => {
    const w = fresh();
    const r = checkFile(w, sample("pz"));
    expect(r.lines.length).toBe(30);
    expect(r.lines.filter((l) => l.errs.length).map((l) => l.errs[0])).toEqual(["מופיע פעמיים בקובץ", "טלפון לא תקין", "רמה 5 לא נכללת בתוכנית", "הזכאות פגה ב-30/11/2026"]);
    const rows = r.lines.flatMap((l) => (l.ok ? [l.ok] : []));
    const n = w.people.length;
    apply(w, { t: "import", nb: "pz", file: "x", rows, bad: 4 });
    expect(w.people.length).toBe(n + 26);
    apply(w, { t: "import", nb: "pz", file: "x", rows, bad: 4 });
    expect(w.people.length).toBe(n + 26);
    expect(checkFile(w, sample("pz")).lines.every((l) => l.errs.length)).toBe(true);
  });
  it("מספר זהות לא נקלט, ועמודה חסרה עוצרת את הקובץ", () => {
    const w = fresh();
    const t = sample("pz", 2).replace("P-pz-500", "123456782");
    expect(checkFile(w, t).lines[0]!.errs[0]).toContain("מספר זהות");
    expect(checkFile(w, "מזהה,גיל\n1,80").missing).toContain("טלפון");
    expect(parse('a;b\n"x;1";2')).toEqual([["a", "b"], ["x;1", "2"]]);
  });
  it("שיבוץ מאזן עומס, שיחת היכרות נכנסת לתור, ובלי מדידה לא נסגרת", () => {
    const w = fresh();
    const free = unassigned(w, "tm");
    expect(free.length).toBe(6);
    const mv = spread(w, free);
    const k = team(w, "tm").map((t) => t.weight);
    apply(w, { t: "assign", moves: mv });
    const a = team(w, "tm").map((t) => t.weight);
    expect(Math.max(...a) - Math.min(...a)).toBeLessThanOrEqual(Math.max(...k) - Math.min(...k) + 0.01);
    const p = w.people.find((x) => x.id === mv[0]![0])!;
    expect(flag(w, p)?.r).toBe("new");
    apply(w, { t: "welcome", pid: p.id, goals: ["move"], barriers: ["fall"], a: [1, 1, 0, 2, 1], channel: "phone" });
    expect(p.meas.length).toBe(1);
    expect(flag(w, p)?.r).not.toBe("new");
  });
});

describe("צוות", () => {
  it("בהיעדרות הפניות עוברות למחליפה וחוזרות לבד", () => {
    const w = fresh();
    const n = queue(w, "pz-c1").length, r = queue(w, "pz-c2").length;
    expect(n).toBeGreaterThan(0);
    apply(w, { t: "away", comp: "pz-c1", until: 2, cover: "pz-c2" });
    expect(queue(w, "pz-c1").length).toBe(0);
    expect(queue(w, "pz-c2").length).toBe(n + r);
    apply(w, { t: "tick", days: 3 });
    expect(w.people.filter((p) => p.comp === "pz-c1").every((p) => compNow(w, p) === "pz-c1")).toBe(true);
  });
});

describe("מפעילים ותשלום", () => {
  it("מפגש בלי דיווח חוסם תשלום, ורישום שלו משחרר", () => {
    const w = fresh();
    const m = prev(w);
    const r = payments(w, m).find((x) => x.gaps)!;
    expect(payBlock(r, true)).toContain("חסר דיווח");
    apply(w, { t: "pay", month: m, prov: r.prov, sum: r.sum });
    expect(w.ops.pay[`${m}|${r.prov}`]).toBeUndefined();
    for (const g of gaps(w, m, m + 30).filter((x) => x.s.provider === r.prov)) apply(w, { t: "roll", svc: g.s.id, day: g.day, came: w.people.flatMap((p) => p.enr.filter((e) => e.svc === g.s.id).map((e) => e.id)) });
    const q = payments(w, m).find((x) => x.prov === r.prov)!;
    expect(q.gaps).toBe(0);
    expect(q.sum).toBeGreaterThan(r.sum);
    apply(w, { t: "pay", month: m, prov: r.prov, sum: 1 });
    expect(w.ops.pay[`${m}|${r.prov}`]!.sum).toBe(q.sum);
    for (const p of w.people) expect(wallet(w, p).used).toBeLessThanOrEqual(WALLET);
  });
  it("סכום התשלומים שווה לכל מה שירד מהארנקים", () => {
    const w = fresh();
    const m = prev(w);
    const led = w.people.flatMap((p) => p.led).filter((l) => l[0] >= m && l[0] < monthStart(w.day)).reduce((a, l) => a + l[1], 0);
    expect(payments(w, m).reduce((a, r) => a + r.sum, 0)).toBe(led);
  });
  it("מפעיל בלי ביטוח לא פותח קבוצה, ותזכורת סוגרת את המשימה", () => {
    const w = fresh();
    const p = provOf(w, "יד לשכן")!;
    expect(ready(w, p)).toBe(false);
    const n = w.services.length;
    const add = { t: "svcadd", nb: "rm", tpl: "give", provider: p.name, days: [2], hour: "09:00", place: "x", walk: 5, cap: 20, start: 7 } as const;
    apply(w, add);
    expect(w.services.length).toBe(n);
    const j = jobs(w).find((x) => x.kind === "doc" && x.when === 0)!;
    apply(w, { t: "nag", key: j.key, ...j.nag! });
    apply(w, { t: "tick", days: 3 });
    expect(ready(w, p)).toBe(true);
    apply(w, add);
    expect(w.services.length).toBe(n + 1);
  });
  it("סגירת קבוצה מעבירה כל אדם למלווה שלו, והנקודות חוזרות", () => {
    const w = fresh();
    const s = w.services.find((x) => x.nb === "pz" && x.tpl === "walk")!;
    const ps = w.people.filter((p) => active(p).some((e) => e.svc === s.id) && p.hospital === undefined && p.callback === undefined);
    const held = wallet(w, ps[0]!).held;
    apply(w, { t: "svcset", id: s.id, status: "closed" });
    expect(ps.every((p) => flag(w, p)?.r === "closed" || p.handled === w.day)).toBe(true);
    expect(wallet(w, ps[0]!).held).toBeLessThan(held);
  });
  it("תזכורת נוכחות: המפעיל מדווח למחרת", () => {
    const w = fresh();
    const g = gaps(w)[0]!;
    apply(w, { t: "nag", key: g.key, who: g.s.provider, text: "" });
    apply(w, { t: "tick", days: 1 });
    expect(gaps(w, -7).some((x) => x.key === g.key)).toBe(false);
    expect(w.people.some((p) => p.enr.some((e) => e.svc === g.s.id && recorded(e, g.day)))).toBe(true);
  });
});

describe("הקמת שכונה", () => {
  it("לא נפתחת לפני שכל התנאים סגורים, ואז עובדת מיד", () => {
    const w = fresh();
    const nb = w.nbs.find((n) => n.setup)!;
    apply(w, { t: "nbopen", nb: nb.id });
    expect(nb.setup).toBeDefined();
    expect(byNb(w).some((b) => b.id === nb.id)).toBe(false);
    apply(w, { t: "compadd", nb: nb.id, name: "מירי" });
    apply(w, { t: "provdoc", id: provOf(w, "יד לשכן")!.id, doc: "insurance", until: 300 });
    for (let i = 0; i < 4; i++) apply(w, { t: "import", nb: nb.id, file: `f${i}`, bad: 0, rows: checkFile(w, sample(`${nb.id}${i}`)).lines.flatMap((l) => (l.ok ? [l.ok] : [])) });
    apply(w, { t: "assign", moves: spread(w, unassigned(w, nb.id)) });
    for (const k of ["train", "drill"]) apply(w, { t: "nbcheck", nb: nb.id, k, on: true });
    expect(gates(w, nb).filter((g) => !g.done)).toEqual([]);
    apply(w, { t: "nbopen", nb: nb.id });
    expect(nb.setup).toBeUndefined();
    expect(byNb(w).find((b) => b.id === nb.id)!.n).toBe(104);
    expect(queue(w, w.comps.find((c) => c.nb === nb.id)!.id).every((i) => i.r === "new")).toBe(true);
    apply(w, { t: "tick", days: 30 });
    expect(byNb(w).find((b) => b.id === nb.id)!.active).toBeGreaterThan(30);
  });
});

describe("דוחות", () => {
  it("אין שם של אדם באף דוח, ותא שנראה כמו נוסחה מנוטרל", () => {
    const w = fresh();
    apply(w, { t: "view", pid: "pz-000" });
    for (const r of REPORTS) {
      const t = csv(r.rows(w, { month: prev(w) }));
      expect(t.split("\n").length).toBeGreaterThan(1);
      for (const p of w.people.slice(0, 300)) expect(t).not.toContain(`${p.first} ${p.last}׳`);
    }
    expect(csv([["=1+1", 'a"b']])).toBe('\uFEFF\'=1+1,"a""b"');
  });
});

describe("מצב ייצור", () => {
  it("הזמן מתקדם בלי להמציא נוכחות, מדידה או נשירה", () => {
    const w = fresh();
    w.real = true;
    const n = (x: World) => x.people.reduce((a, p) => a + p.enr.reduce((b, e) => b + e.att.length, 0) + p.meas.length, 0);
    const k = n(w), q = queue(w, RONIT).length;
    apply(w, { t: "tick", days: 5 });
    expect(n(w)).toBe(k);
    expect(gaps(w).length).toBeGreaterThan(20);
    expect(queue(w, RONIT).length).toBeGreaterThanOrEqual(q);
    expect(tpl(w.services[0]!)).toBeDefined();
  });
});
