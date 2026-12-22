// מי רואה מה ומי יכול לעשות מה. קובץ אחד, בלי תלות בשרת או במסך, כדי שאפשר יהיה לבדוק את כולו.
import { compNow, live, svcOf, trailing } from "./core";
import { BARRIER_IDS, SMALL } from "./data";
import { keptAll } from "./match";
import { byNb, change, needs, outcome, supply, trend, usage, works } from "./metrics";
import { pals } from "./sim";
import type { Action, Person, Role, Service, World } from "./types";

export interface User {
  id: string;
  name: string;
  role: Role;
  /** אזרח: התיק שלו */
  pid?: string;
  comp?: string;
  prov?: string;
  /** ניהול: השכונות שבאחריותו. ריק: כולן */
  nbs?: string[];
  /** ניהול במטה: רשאי לאשר הסכם ופרטיות, ולהקים שכונה */
  hq?: boolean;
  /** חוקר מאושר: רק דוח המדידה */
  research?: boolean;
}

const own = (u: User, nb: string | undefined) => !!nb && (!u.nbs?.length || u.nbs.includes(nb));
/** הרשאה לפעולה. מה שלא כתוב כאן, אסור */
export function may(w: World, u: User, a: Action): boolean {
  if ("role" in a && a.role !== u.role) return false;
  const p = "pid" in a ? w.people.find((x) => x.id === a.pid) : undefined;
  if ("pid" in a && !p) return false;
  const nbOf = (svc: string) => w.services.find((s) => s.id === svc);
  switch (u.role) {
    case "citizen": {
      if (!p || p.id !== u.pid) return false;
      if (a.t === "enroll") return nbOf(a.svc)?.nb === p.nb;
      if (a.t === "leave" || a.t === "cancel" || a.t === "answer") return p.enr.some((e) => e.id === a.eid);
      return a.t === "callback" || a.t === "goals" || a.t === "family";
    }
    case "companion": {
      if (!p || !u.comp || compNow(w, p) !== u.comp) return false;
      if (a.t === "enroll" || a.t === "propose") return nbOf(a.svc)?.nb === p.nb;
      if (a.t === "leave" || a.t === "cancel") return p.enr.some((e) => e.id === a.eid);
      if (a.t === "talk") return a.fixes.every((f) => !("svc" in f) || nbOf(f.svc)?.nb === p.nb);
      return ["noanswer", "dismiss", "asked", "measure", "welcome", "view", "hospital"].includes(a.t);
    }
    case "provider":
      return a.t === "roll" && nbOf(a.svc)?.provider === u.prov && (a.day ?? w.day) <= w.day && (a.day ?? w.day) >= w.day - 2;
    case "ops":
      switch (a.t) {
        case "import": case "compadd": case "nbopen": return own(u, a.nb);
        case "nbcheck": return own(u, a.nb) && (!["deal", "privacy"].includes(a.k) || !!u.hq);
        case "nbadd": case "prov": return a.t === "prov" || !!u.hq;
        case "assign": return a.moves.length > 0 && a.moves.every(([pid]) => own(u, w.people.find((x) => x.id === pid)?.nb));
        case "away": case "back": return own(u, w.comps.find((c) => c.id === a.comp)?.nb);
        case "svcadd": return own(u, a.nb);
        case "svcset": return own(u, nbOf(a.id)?.nb);
        case "roll": return own(u, nbOf(a.svc)?.nb) && (a.day ?? w.day) <= w.day;
        case "provdoc": case "nag": return true;
        case "pay": return !!u.hq;
        default: return false;
      }
    case "state":
      return a.t === "decide" || a.t === "rules";
  }
}

const bare = (w: World): World => ({ ...w, people: [], log: [], decisions: [], asked: {}, last: null, ops: { prov: [], pay: {}, batches: [], nag: {} } });
const palsOf = (w: World, xs: Service[]) => Object.fromEntries(xs.map((s) => [s.id, pals(w, s)]));

/** המידע שיוצא מהשרת לכל תפקיד. מה שלא נשלח, אי אפשר לראות גם בקריאה ישירה */
export function view(w: World, u: User): World {
  const base = bare(w);
  switch (u.role) {
    case "citizen": {
      const p = w.people.find((x) => x.id === u.pid);
      if (!p) return { ...base, nbs: [], comps: [], services: [] };
      const ss = w.services.filter((s) => s.nb === p.nb || p.enr.some((e) => e.svc === s.id));
      return { ...base, nbs: w.nbs.filter((n) => n.id === p.nb), comps: w.comps.filter((c) => c.id === p.comp), services: ss, people: [p], log: w.log.filter((l) => l.pid === p.id), agg: { kept: keptAll(w) }, pals: palsOf(w, ss) };
    }
    case "companion": {
      const me = w.comps.find((c) => c.id === u.comp);
      if (!me) return { ...base, nbs: [], comps: [], services: [] };
      const ps = w.people.filter((p) => compNow(w, p) === me.id);
      const ids = new Set(ps.map((p) => p.id));
      const ss = w.services.filter((s) => s.nb === me.nb);
      return { ...base, nbs: w.nbs.filter((n) => n.id === me.nb), comps: w.comps.filter((c) => c.nb === me.nb), services: ss, people: ps, log: w.log.filter((l) => l.pid && ids.has(l.pid)), agg: { kept: keptAll(w) }, pals: palsOf(w, ss) };
    }
    case "provider": {
      const ss = w.services.filter((s) => s.provider === u.prov);
      const mine = new Set(ss.map((s) => s.id));
      const ps = w.people.flatMap((p): Person[] => {
        const enr = p.enr.filter((e) => mine.has(e.svc) && e.status === "active");
        if (!enr.length) return [];
        // המפעיל יודע רק שהאדם לא מגיע היום, לא למה
        const cut = p.hospital === undefined ? enr : enr.map((e) => ({ ...e, att: e.att.some((a) => a[0] === w.day) ? e.att : [...e.att, [w.day, "cancelled"] as [number, "cancelled"]] }));
        const eids = new Set(enr.map((e) => e.id));
        return [{ id: p.id, first: p.first, last: p.last.slice(0, 1), g: p.g, age: 0, level: 1, nb: p.nb, comp: "", lang: "", mobility: "walk", alone: false, morning: false, goals: [], barriers: [], channel: "phone", joined: p.joined, lastContact: 0, tries: 0, enr: cut.map((e) => ({ ...e, note: undefined, why: undefined })), led: p.led.filter((l) => eids.has(l[2])), dismissed: {}, share: false, meas: [] }];
      });
      return { ...base, nbs: w.nbs.filter((n) => ss.some((s) => s.nb === n.id)), comps: [], services: ss, people: ps, ops: { ...base.ops, prov: w.ops.prov.filter((p) => p.name === u.prov) } };
    }
    case "ops": {
      const nbs = w.nbs.filter((n) => own(u, n.id));
      const ok = new Set(nbs.map((n) => n.id));
      const ps = w.people.filter((p) => ok.has(p.nb)).map((p) => ({ ...p, dismissed: {}, family: undefined }));
      return { ...base, nbs, comps: w.comps.filter((c) => ok.has(c.nb)), services: w.services.filter((s) => ok.has(s.nb)), people: ps, log: w.log.filter((l) => !l.pid), ops: u.hq ? w.ops : { ...w.ops, pay: {}, batches: w.ops.batches.filter((b) => ok.has(b.nb)) }, agg: { "usage|": usage(w) } };
    }
    case "state": {
      const mask = (n: number) => (n > 0 && n < SMALL ? 1 : n);
      const agg: Record<string, unknown> = {
        "byNb|": byNb(w).filter((b) => b.n >= SMALL || !b.n).map((b) => ({ ...b, low: mask(b.low), wait: mask(b.wait), late: mask(b.late) })),
        "supply|": supply(w).map((s) => ({ ...s, wait: mask(s.wait), asked: mask(s.asked) })),
        "trend|": trend(w), "needs|": needs(w), "change|": change(w), "usage|": usage(w), kept: keptAll(w),
      };
      for (const b of [null, ...BARRIER_IDS]) agg[`works|${b}`] = works(w, b).map((x) => (x.n < SMALL ? { ...x, n: 0, kept: 0, rate: 0, att: 0 } : x));
      for (const d of w.decisions) agg[`outcome|${d.id}`] = outcome(w, d);
      return { ...base, nbs: live(w), comps: [], services: w.services.filter((s) => s.status !== "draft"), decisions: w.decisions, asked: Object.fromEntries(Object.entries(w.asked).map(([k, n]) => [k, mask(n)])), log: w.log.filter((l) => l.kind === "decision" && !l.pid), agg };
    }
  }
}
/** פרטי זיהוי נשמרים בנפרד מהאירועים. כאן הם יורדים מפעולת קליטה לפני שהיא נרשמת */
export function split(a: Action): { a: Action; ids: { ext: string; first: string; last: string; phone: string }[] } {
  if (a.t !== "import") return { a, ids: [] };
  return { a: { ...a, rows: a.rows.map((r) => ({ ...r, first: "", last: "", phone: "" })) }, ids: a.rows.map((r) => ({ ext: r.ext, first: r.first, last: r.last, phone: r.phone })) };
}
export { svcOf, trailing };
