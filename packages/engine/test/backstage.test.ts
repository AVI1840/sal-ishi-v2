// מאחורי הקלעים: הסוכנים והכיבוי, בדיקת האלגוריתם, גרסאות ההגדרות, וכל שורה ב"גבולות ואחריות".
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { may, view, type User } from "../src/access";
import { LIMITS, probe, rerank } from "../src/backstage";
import { clean, refuse } from "../src/checks";
import { active, tpl } from "../src/core";
import { AGENT_IDS, BARRIER_IDS, isBody, SMALL, TPL } from "../src/data";
import { market, search } from "../src/find";
import { fair } from "../src/fit";
import { agents, goals, headline, suppliers } from "../src/goals";
import { focus, ideas } from "../src/insight";
import { match, pickTop, ranked, recommend } from "../src/match";
import { kpis } from "../src/kpi";
import { needs } from "../src/metrics";
import { jobs } from "../src/ops";
import { flag, queue } from "../src/triage";
import { offers, payFlow } from "../src/supplier";
import { ENGINE } from "../src/version";
import { apply } from "../src/world";
import type { Action, AgentId, Rules, World } from "../src/types";
import { monthStart } from "../src/util";

let w: World;
beforeAll(() => {
  w = world(new Date("2026-12-24T10:00:00"));
}, 60_000);
const user = (id: string): User => USERS.find((u) => u.id === id)!;
const copy = () => structuredClone(w);
const run = (x: World, a: Action, by = "state") => apply(x, a, { by, engine: ENGINE });
const off = (...ids: AgentId[]) => {
  const x = copy();
  run(x, { t: "rules", rules: { off: ids }, label: "כיבוי" });
  return x;
};
const paid = () => monthStart(monthStart(w.day) - 1);
/** כל מה שלא תלוי בסוכנים: בטיחות, בקשות של אנשים ותשלום מעוכב */
const must = (x: World) => ({
  safety: x.people.flatMap((p) => { const f = flag(x, p); return f && ["hospital", "callback", "safe", "missed", "closed"].includes(f.r) ? [`${p.id}|${f.r}`] : []; }),
  asks: jobs(x).filter((j) => j.kind === "case" || j.kind === "req" || j.kind === "sug").map((j) => j.key),
  pay: suppliers(x).filter((s) => s.pay.gaps).map((s) => `${s.name}|${s.todo.find((t) => t.k === "pay")?.title}`),
});

describe("הסוכנים", () => {
  it("חמישה, כל אחד עם מה מצא, מה מחכה, מי מחליט וממי הוא מקבל נתונים", () => {
    const a = agents(w);
    expect(a.list.map((x) => x.id)).toEqual(AGENT_IDS);
    for (const x of a.list) {
      for (const t of [x.did, x.waits, x.looks, x.how, x.approves, x.forbidden]) expect(t.length).toBeGreaterThan(3);
      expect(x.off).toBe(false);
      expect(x.blocked).toBe("");
    }
    expect(a.list.find((x) => x.id === "motivate")!.from).toEqual(["match"]);
  });
  it("תוצאה זהה בדפדפן ובשרת, ובלי שם ובלי מזהה", () => {
    const v = view(w, user("state"));
    expect(agents(v)).toEqual(agents(w));
    const t = JSON.stringify(agents(v));
    for (const p of w.people.slice(0, 200)) { expect(t).not.toContain(p.id); expect(t).not.toContain(`${p.first} ${p.last}`); }
  });
  it("כל כיבוי משנה רק את מה שלו", () => {
    const base = { needs: needs(w).map((n) => n.key), offers: offers(w, "סטודיו תנועה").length, nags: jobs(w).filter((j) => j.nag).length, measure: w.people.filter((p) => flag(w, p)?.r === "measure").length };
    const p = w.people.find((q) => q.comp === "pz-c0" && recommend(w, q).length)!;
    expect(base.needs.some((k) => k.startsWith("open|"))).toBe(true);
    expect(base.nags).toBeGreaterThan(0);
    expect(base.measure).toBeGreaterThan(0);

    const map = off("map");
    expect(needs(map).some((n) => n.key.startsWith("open|"))).toBe(false);
    expect(needs(map).map((n) => n.key)).toEqual(base.needs.filter((k) => !k.startsWith("open|")));
    expect(offers(map, "סטודיו תנועה")).toHaveLength(0);
    expect(recommend(map, p).map((m) => m.s.id)).toEqual(recommend(w, p).map((m) => m.s.id));
    expect(jobs(map).filter((j) => j.nag).length).toBe(base.nags);

    const up = off("update");
    expect(jobs(up).some((j) => j.nag)).toBe(false);
    expect(suppliers(up).flatMap((s) => s.todo).filter((t) => t.k === "doc" || t.k === "pay").every((t) => !t.action)).toBe(true);
    expect(needs(up).map((n) => n.key)).toEqual(base.needs);

    const m = off("match");
    expect(recommend(m, p)).toEqual([]);
    expect(market(m, p).picks).toEqual([]);
    expect(search(m, p).length).toBe(search(w, p).length);
    expect(market(m, p).rows.length).toBeGreaterThan(0);
    expect(ideas(m, p, flag(m, p)).some((i) => i.agent === "התאמה")).toBe(false);
    expect(agents(m).list.find((x) => x.id === "motivate")!.blocked).toContain("לא קיבל נתונים מסוכן התאמה");

    const mo = off("motivate");
    for (const q of mo.people.filter((x) => x.comp === "pz-c0")) expect(ideas(mo, q, flag(mo, q)).some((i) => i.agent === "מוטיבציה")).toBe(false);
    expect(recommend(mo, p).length).toBeGreaterThan(0);

    const me = off("measure");
    expect(me.people.filter((q) => flag(me, q)?.r === "measure")).toHaveLength(0);
    expect(needs(me).map((n) => n.key)).toEqual(base.needs);
  });
  it("כיבוי של כולם לא מסתיר אירוע בטיחות, בקשה של אדם או תשלום מעוכב", () => {
    const x = off(...AGENT_IDS);
    const a = must(w), b = must(x);
    expect(a.safety.length).toBeGreaterThan(0);
    expect(a.asks.length).toBeGreaterThan(0);
    expect(a.pay.length).toBeGreaterThan(0);
    expect(b).toEqual(a);
    expect(payFlow(x, "סטודיו תנועה", paid())).toEqual(payFlow(w, "סטודיו תנועה", paid()));
    expect(agents(x).list.every((y) => y.off && y.did === "כבוי")).toBe(true);
  });
});

describe("האלגוריתם", () => {
  it("שלוש דמויות שלא קיימות, עם כל ההתאמות, חמשת השיקולים ומה סונן", () => {
    const xs = probe(w);
    expect(xs).toHaveLength(3);
    for (const x of xs) {
      expect(w.people.some((p) => p.id === x.id)).toBe(false);
      expect(x.rows.length).toBeGreaterThan(3);
      for (const r of x.rows) expect(r.layers.map((l) => l.id)).toEqual(["prevention", "motivation", "fit", "social", "proximity"]);
      for (const o of x.out) expect(o.why.length).toBeGreaterThan(3);
    }
    expect(xs.some((x) => x.out.length)).toBe(true);
  });
  it("לא נוגע בנתונים, לא נכנס למדדים, וזהה בדפדפן ובשרת", () => {
    const x = copy();
    const before = JSON.stringify(x);
    probe(x);
    expect(JSON.stringify(x)).toBe(before);
    expect([kpis(x), headline(x), goals(x)]).toEqual([kpis(w), headline(w), goals(w)]);
    const strip = (y: ReturnType<typeof probe>) => y.map((p) => ({ name: p.name, rows: p.rows.map((r) => [r.s.id, r.score]), out: p.out }));
    expect(strip(probe(view(w, user("state"))))).toEqual(strip(probe(w)));
  });
  it("אותו חישוב כמו בהתאמה ובהמלצה", () => {
    for (const p of w.people.filter((q) => q.goals.length).slice(0, 40)) {
      const rows = ranked(w, p);
      expect(rerank(rows, w.rules.weights).map((m) => [m.s.id, m.score])).toEqual(rows.map((m) => [m.s.id, m.score]));
      expect(pickTop(rerank(rows, w.rules.weights), 3).map((m) => m.s.id)).toEqual(recommend(w, p, 3).map((m) => m.s.id));
    }
    const weights = { prevention: 0, motivation: 0, fit: 0, social: 0, proximity: 50 };
    const r = rerank(probe(w)[0]!.rows, weights);
    expect(r[0]!.score).toBe(r[0]!.layers.find((l) => l.id === "proximity")!.score);
  });
});

describe("ההגדרות: גרסה, שחזור ויומן", () => {
  it("כל שינוי הוא גרסה, הערכים הקודמים נשמרים, וחזרה היא גרסה חדשה", () => {
    const x = copy();
    const v = x.rules.version;
    const was = x.rules.redFlag;
    run(x, { t: "rules", rules: { redFlag: 0.4 }, label: "דגל אדום ל-40%" });
    expect(x.rules.version).toBe(v + 1);
    const old = x.rules.past!.at(-1)!;
    expect(old).toMatchObject({ version: v, day: x.day, label: "דגל אדום ל-40%" });
    expect(old.rules.redFlag).toBe(was);
    expect(x.log.at(-1)).toMatchObject({ kind: "decision", text: "דגל אדום ל-40%" });
    run(x, { t: "rules", rules: { ...old.rules, off: old.rules.off ?? [] }, label: `חזרה לגרסה ${v}` });
    expect(x.rules.version).toBe(v + 2);
    expect(x.rules.redFlag).toBe(was);
    expect(x.rules.past).toHaveLength((w.rules.past?.length ?? 0) + 2);
  });
  it("רק מטה התוכנית משנה כלל, והבדיקה מקבלת כיבוי ודוחה סוכן לא מוכר", () => {
    const a: Action = { t: "rules", rules: { off: ["map"] }, label: "כיבוי" };
    expect(may(w, user("state"), a)).toBe(true);
    for (const id of ["ops", "ops-pz", "fin", "prof", "ronit", "studio", "haim"]) expect(may(w, user(id), a)).toBe(false);
    expect(refuse(w, a, user("state"))).toBeNull();
    expect(clean(a)).not.toBeNull();
    // מה שלא מוכר לא עובר פנימה
    expect(JSON.stringify(clean({ ...a, rules: { off: ["nobody"] } }) ?? {})).not.toContain("nobody");
    expect(JSON.stringify(clean({ ...a, rules: { past: [] } }) ?? {})).not.toContain("past");
  });
});

describe("גבולות ואחריות: לכל שורה יש בדיקה", () => {
  const state = () => view(w, user("state"));
  const proofs: Record<string, () => void> = {
    "no-write": () => {
      const x = copy();
      const before = JSON.stringify(x);
      agents(x); needs(x); jobs(x); suppliers(x); probe(x);
      for (const p of x.people.slice(0, 60)) { ideas(x, p, flag(x, p)); recommend(x, p); }
      queue(x, "pz-c0"); focus(x, "pz-c0");
      expect(JSON.stringify(x)).toBe(before);
    },
    "enroll": () => {
      const p = w.people.find((q) => q.id === user("haim").pid)!;
      const s = w.services.find((y) => y.nb === p.nb)!;
      for (const id of ["ops", "ops-pz", "state", "studio", "fin"]) expect(may(w, user(id), { t: "enroll", pid: p.id, svc: s.id, role: user(id).role })).toBe(false);
      expect(may(w, user("haim"), { t: "enroll", pid: p.id, svc: s.id, role: "citizen" })).toBe(true);
    },
    "money": () => {
      const a: Action = { t: "approve", prov: "סטודיו תנועה", month: paid(), sum: 1 };
      for (const id of ["ops-pz", "prof", "ronit", "studio", "haim", "state"]) expect(may(w, user(id), a)).toBe(false);
      expect(may(w, user("fin"), a)).toBe(true);
    },
    "two-people": () => {
      const x = copy();
      x.ops.pay[`${paid()}|ספק`] = { sum: 1, day: x.day, by: "fin", st: "approved" } as never;
      const a: Action = { t: "transfer", prov: "ספק", month: paid(), ref: "1", ok: true } as never;
      expect(refuse(x, a, user("fin"))).toContain("מי שאישר");
    },
    "rules": () => {
      expect(may(w, user("ops"), { t: "rules", rules: {}, label: "x" })).toBe(false);
      const x = copy();
      run(x, { t: "rules", rules: {}, label: "בדיקה" });
      expect(x.rules.version).toBe(w.rules.version + 1);
      expect(x.log.at(-1)!.text).toBe("בדיקה");
    },
    "safe": () => {
      const p = structuredClone(w.people.find((q) => q.limit?.st === "ask" || q.limit?.st === "no") ?? { ...w.people[0]!, limit: { st: "ask", day: w.day, by: "ronit" } });
      expect(ranked(w, p).some((m) => isBody(tpl(m.s)))).toBe(false);
      expect(recommend(w, p).some((m) => isBody(tpl(m.s)))).toBe(false);
      // ובלי ההנחיה כן מוצעת, כדי שהבדיקה תבדוק משהו
      expect(ranked(w, { ...p, limit: undefined, mobility: "walk" }).some((m) => isBody(tpl(m.s)))).toBe(true);
    },
    "no-name": () => {
      const v = state();
      expect(v.people).toHaveLength(0);
      const t = JSON.stringify(v.agg);
      for (const p of w.people.slice(0, 300)) expect(t).not.toContain(`"${p.id}"`);
    },
    "small": () => {
      for (const p of state().agg!["places|"] as { field: { moving: number | null; need: number | null; start: number | null } }[])
        for (const n of [p.field.moving, p.field.need, p.field.start]) expect(n === null || n === 1 || n === 0 || n >= SMALL).toBe(true);
    },
    "provider": () => {
      for (const p of view(w, user("studio")).people) {
        expect(p.barriers).toHaveLength(0);
        expect(p.goals).toHaveLength(0);
        expect(p.phone).toBeUndefined();
        expect(p.limit).toBeUndefined();
        expect(p.hospital).toBeUndefined();
      }
    },
    "blind": () => {
      const p = w.people.find((q) => q.goals.length)!;
      const s = w.services.find((y) => y.nb === p.nb && !y.status)!;
      expect(match(w, { ...p, first: "אחר", last: "שם", phone: "0500000000", address: "רחוב אחר", id: "x" }, s).score).toBe(match(w, p, s).score);
    },
    "fair": () => {
      const rows = fair(w);
      for (const r of rows) if (r.gap.length) expect(r.n).toBeGreaterThanOrEqual(30);
      // כשיש שתי קבוצות בלבד, "כל השאר" הוא הקבוצה השנייה, ואפשר לבדוק את הפער
      for (const dim of ["מגדר", "גיל"]) {
        const [a, b] = rows.filter((r) => r.dim === dim);
        for (const [x, y] of [[a!, b!], [b!, a!]]) for (const k of ["fast", "kept", "open"] as const)
          expect(x.gap.includes(k)).toBe(x.n >= 30 && x[k] !== null && y[k] !== null && y[k]! - x[k]! > 0.1);
      }
    },
    "slip": () => {
      const slip = w.comps.flatMap((c) => focus(w, c.id).slip);
      expect(slip.length).toBeGreaterThan(0);
      for (const x of slip) {
        const n = (a: number, b: number) => x.p.enr.flatMap((e) => e.att).filter((y) => y[1] === "came" && y[0] >= a && y[0] < b).length;
        expect(n(w.day - 56, w.day - 28)).toBeGreaterThanOrEqual(3);
        expect(n(w.day - 28, w.day)).toBeLessThanOrEqual(n(w.day - 56, w.day - 28) * 0.6);
      }
    },
    "swap": () => {
      // אותם אנשים, פעם כשאחרים עם אותו קושי התמידו ופעם כשלא
      const swaps = (kept: number) => {
        const x: World = { ...w, agg: { kept: Object.fromEntries(TPL.flatMap((t) => ["", ...BARRIER_IDS.map((b) => `|${b}`)].map((b) => [`${t.key}${b}`, { n: 20, kept }]))) } };
        return x.people.filter((q) => q.goals.length && q.hospital === undefined && active(q).length).slice(0, 200).flatMap((q) => ideas(x, { ...q, barriers: [{ id: "far", since: w.day - 30 }, ...q.barriers] }, { eid: active(q)[0]!.id } as never)).filter((i) => i.fix.k === "swap").length;
      };
      expect(swaps(20)).toBeGreaterThan(0);
      expect(swaps(7)).toBe(0);
    },
    "off": () => expect(must(off(...AGENT_IDS))).toEqual(must(w)),
  };
  it("אין שורה בלי בדיקה ואין בדיקה בלי שורה", () => {
    expect(LIMITS.map((l) => l.id).sort()).toEqual(Object.keys(proofs).sort());
    expect(new Set(LIMITS.map((l) => l.group))).toEqual(new Set(["מה לא נעשה לבד", "מי מחליט", "על מה לא מסתכלים", "איך בודקים"]));
  });
  it("שני הספים כתובים כמספרים", () => {
    expect(LIMITS.find((l) => l.id === "slip")!.text).toMatch(/3 .*40%/);
    expect(LIMITS.find((l) => l.id === "swap")!.text).toContain("40%");
  });
  for (const id of ["no-write", "enroll", "money", "two-people", "rules", "safe", "no-name", "small", "provider", "blind", "fair", "slip", "swap", "off"]) it(id, () => proofs[id]!(), 30_000);
});
