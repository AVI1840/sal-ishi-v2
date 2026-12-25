// מי רואה מה ומי יכול לעשות מה. קובץ אחד, בלי תלות בשרת או במסך, כדי שאפשר יהיה לבדוק את כולו.
import { away, enrolled, openGuests } from "./attendance";
import { compNow, live, svcOf, trailing } from "./core";
import { BARRIER_IDS, SMALL } from "./data";
import { breadthOf, kpis, levels, routes, stages } from "./kpi";
import { fair, overs, ready } from "./fit";
import { keptAll } from "./match";
import { byNb, change, field, hide, needs, outcome, supply, trend, usage, works } from "./metrics";
import { since } from "./verify";
import { agents, chances, goals, headline, beforeAfter, places, single, suppliers } from "./goals";
import { dependency, mine as mineOf, offers } from "./supplier";
import { provPay, type ProvPay } from "./ops";
import { pals } from "./world";
import { monthStart } from "./util";
import type { Action, Person, Role, Service, World, Contact } from "./types";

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
  /** בקרה כספית: מאשר תשלומים ורושם אסמכתאות */
  fin?: boolean;
  /** הגורם המקצועי: כניסה של סוגי שירות לסל, ובקשות שעלו לרמה הארצית */
  prof?: boolean;
  /** מנהל משתמשים והרשאות בשרת */
  admin?: boolean;
  /** כשהמערכת מחולקת לפי רשויות: הרשות, או הרשויות, שהמשתמש שייך אליהן. ריק: תפקיד ארצי */
  auth?: string | string[];
}
/** תפקיד שיכול לפעול בלי שיוך לרשות */
export const wide = (u: Pick<User, "role" | "hq" | "fin" | "prof" | "admin" | "research">) => u.role === "state" || (u.role === "ops" && !!(u.hq || u.fin || u.prof || u.admin || u.research));
/** הרשויות שמשתמש רשאי להיכנס אליהן. עובד מקומי בלי שיוך לא נכנס לשום רשות */
export const authsOf = (u: User, all: string[]) => (u.auth ? all.filter((a) => [u.auth].flat().includes(a)) : wide(u) ? all : []);
/** תפקיד ארצי צר: רואה רק מה שנדרש להחלטה שלו */
const narrow = (u: User) => u.role === "ops" && !u.hq && !u.nbs?.length && (!!u.fin || !!u.prof || !!u.admin);

const own = (u: User, nb: string | undefined) => !!nb && (!u.nbs?.length || u.nbs.includes(nb));
/** הרשאה לפעולה. מה שלא כתוב כאן, אסור */
export function may(w: World, u: User, a: Action): boolean {
  // נשארת רק כדי לבנות מחדש יומן ישן. נוכחות נרשמת ב-report
  if (a.t === "roll" || a.t === "pay" || a.t === "payref") return false;
  if ("role" in a && a.role !== u.role) return false;
  const p = "pid" in a ? w.people.find((x) => x.id === a.pid) : undefined;
  if ("pid" in a && !p) return false;
  const nbOf = (svc: string) => w.services.find((s) => s.id === svc);
  switch (u.role) {
    case "citizen": {
      if (!p || p.id !== u.pid) return false;
      if (a.t === "enroll") return nbOf(a.svc)?.nb === p.nb;
      if (a.t === "leave" || a.t === "cancel" || a.t === "answer" || a.t === "felt") return p.enr.some((e) => e.id === a.eid);
      if (a.t === "swap") return p.enr.some((e) => e.id === a.eid) && nbOf(a.svc)?.nb === p.nb;
      return a.t === "prefs" || a.t === "callback" || a.t === "goals" || a.t === "family" || a.t === "appeal";
    }
    case "companion": {
      if (a.t === "suggest") return w.comps.find((c) => c.id === u.comp)?.nb === a.nb;
      if (!p || !u.comp || compNow(w, p) !== u.comp) return false;
      if (a.t === "enroll" || a.t === "propose") return nbOf(a.svc)?.nb === p.nb && (a.t === "enroll" || !a.eid || p.enr.some((e) => e.id === a.eid));
      if (a.t === "leave" || a.t === "cancel") return p.enr.some((e) => e.id === a.eid);
      if (a.t === "swap") return p.enr.some((e) => e.id === a.eid) && nbOf(a.svc)?.nb === p.nb;
      if (a.t === "case") return a.nb === p.nb && (!a.svc || nbOf(a.svc)?.nb === p.nb);
      if (a.t === "guest") return nbOf(a.svc)?.nb === p.nb;
      if (a.t === "talk") return a.fixes.every((f) => !("svc" in f) || nbOf(f.svc)?.nb === p.nb);
      return ["verify", "noanswer", "dismiss", "asked", "measure", "welcome", "limit", "prefs", "book", "view", "edit", "hospital", "review", "track", "stage", "spent", "exit", "disc", "appeal", "meal", "contrib"].includes(a.t);
    }
    case "provider":
      // להציע קבוצה: רק בשם עצמו, ורק בסוג שירות שהוא כבר נותן
      if (a.t === "suggest") return a.role === "provider" && a.name === u.prov && w.services.some((s) => s.provider === u.prov && s.tpl === a.tpl);
      if (a.t === "deliver") return !!p && p.enr.some((e) => e.id === a.eid && nbOf(e.svc)?.provider === u.prov);
      if (a.t === "svcoff") return nbOf(a.svc)?.provider === u.prov && a.day >= w.day;
      // המפעיל מדווח על אירוע בקבוצה שלו, בלי לנקוב באדם
      if (a.t === "case") return !a.pid && !!a.svc && nbOf(a.svc)?.provider === u.prov && nbOf(a.svc)?.nb === a.nb;
      // מתי מותר, נבדק בכלל של הפעולה ולא כאן, כדי שהמפעיל ידע מה לעשות
      return (a.t === "report" || a.t === "fix" || a.t === "fixask") && nbOf(a.svc)?.provider === u.prov;
    case "ops":
      if (narrow(u) && !(u.fin && (a.t === "approve" || a.t === "transfer")) && !(u.prof && (a.t === "reqset" || a.t === "sugset"))) return false;
      switch (a.t) {
        case "import": case "compadd": case "nbopen": case "suggest": case "comm": return own(u, a.nb);
        case "compend": return own(u, w.comps.find((c) => c.id === a.comp)?.nb);
        case "reqset": { const r = w.ops.req?.find((x) => x.id === a.id); return !!r && own(u, r.nb) && (r.at === "mgr" || !!u.hq || !!u.prof); }
        case "sugset": { const x = w.ops.sug?.find((y) => y.id === a.id); return !!x && own(u, x.nb) && (x.st !== "committee" || !!u.hq || !!u.prof); }
        case "nbcheck": return own(u, a.nb) && (!["deal", "privacy"].includes(a.k) || !!u.hq);
        case "nbadd": case "prov": return a.t === "prov" || !!u.hq;
        case "catalog": return !!u.hq;
        case "assign": return a.moves.length > 0 && a.moves.every(([pid]) => own(u, w.people.find((x) => x.id === pid)?.nb));
        case "away": case "back": return own(u, w.comps.find((c) => c.id === a.comp)?.nb);
        case "svcadd": return own(u, a.nb);
        case "svcset": case "svcmove": return own(u, nbOf(a.id)?.nb);
        case "report": case "fix": return own(u, nbOf(a.svc)?.nb);
        case "verify": case "verifyset": return own(u, nbOf(a.svc)?.nb) && p?.nb === nbOf(a.svc)?.nb;
        case "fixset": { const x = w.ops.asks?.find((y) => y.id === a.id); return !!x && own(u, nbOf(x.svc)?.nb); }
        case "deliver": return own(u, p?.nb);
        case "svcoff": return own(u, nbOf(a.svc)?.nb) && a.day >= w.day;
        case "case": return own(u, a.nb) && (!p || p.nb === a.nb);
        case "caseset": return own(u, w.ops.cases?.find((c) => c.id === a.id)?.nb);
        case "provdoc": case "nag": return true;
        case "approve": case "transfer": return !!u.hq || !!u.fin;
        default: return false;
      }
    case "state":
      return a.t === "decide" || a.t === "rules";
  }
}

const sesOf = (w: World, ids: Set<string>) => Object.fromEntries(Object.entries(w.ops.ses ?? {}).filter(([, r]) => ids.has(r.svc)));
/** מי רשאי לתת לאדם קישור אישי: המלווה שלו, או מי שמנהל את השכונה שלו */
export function mayInvite(w: World, u: User, pid: string): boolean {
  const p = w.people.find((x) => x.id === pid);
  if (!p) return false;
  if (u.role === "companion") return !!u.comp && compNow(w, p) === u.comp;
  return u.role === "ops" && !narrow(u) && own(u, p.nb);
}
/** להצגה בלבד: האם להציע למשתמש לרשום נוכחות בקבוצה. הפעולה עצמה עוברת ב-step, ושם נבדקת */
export const canRecord = (w: World, u: User, svc: string) => may(w, u, { t: "report", svc, day: w.day, n: 0, came: [], guests: 0 });
const bare = (w: World): World => ({ ...w, people: [], past: [], log: [], decisions: [], asked: {}, last: null, ops: { prov: [], pay: {}, batches: [], nag: {} } });
/** תיק בלי פרטים אישיים: רק מה שצריך כדי לחשב תשלום */
const slim = (p: Person, name = false): Person => ({
  id: p.id, first: name ? p.first : "", last: name ? p.last.slice(0, 1) : "", g: p.g, age: 0, level: p.level, nb: p.nb, comp: "-", lang: "", mobility: "walk", alone: false, morning: false, goals: [], barriers: [], channel: "phone",
  joined: p.joined, lastContact: 0, tries: 0, enr: p.enr.map((e) => ({ ...e, note: undefined, why: undefined, sel: undefined, fb: undefined, buddy: undefined })), led: p.led, sub: p.sub, dismissed: {}, share: false, meas: [],
});
const palsOf = (w: World, xs: Service[]) => Object.fromEntries(xs.map((s) => [s.id, pals(w, s)]));

/** חישובים על כל התוכנית שזהים לכל מי שמבקש אותם. השרת שומר אותם לכמה שניות */
export type Memo = <T>(key: string, f: () => T) => T;
/** המידע שיוצא מהשרת לכל תפקיד. מה שלא נשלח, אי אפשר לראות גם בקריאה ישירה */
export function view(w: World, u: User, memo: Memo = (_, f) => f()): World {
  const base = bare(w);
  switch (u.role) {
    case "citizen": {
      const p = w.people.find((x) => x.id === u.pid);
      if (!p) return { ...base, nbs: [], comps: [], services: [] };
      const ss = w.services.filter((s) => s.nb === p.nb || p.enr.some((e) => e.svc === s.id));
      return { ...base, nbs: w.nbs.filter((n) => n.id === p.nb), comps: w.comps.filter((c) => c.id === p.comp), services: ss, people: [{ ...p, stages: undefined, work: undefined, route: undefined, visit: p.visit }], log: w.log.filter((l) => l.pid === p.id), agg: { since: since(w), kept: memo("kept", () => keptAll(w)) }, pals: memo(`pals|${ss[0]?.nb}|${ss.length}`, () => palsOf(w, ss)) };
    }
    case "companion": {
      const me = w.comps.find((c) => c.id === u.comp);
      if (!me) return { ...base, nbs: [], comps: [], services: [] };
      const ps = w.people.filter((p) => compNow(w, p) === me.id);
      const ids = new Set(ps.map((p) => p.id));
      const ss = w.services.filter((s) => s.nb === me.nb);
      return { ...base, nbs: w.nbs.filter((n) => n.id === me.nb), comps: w.comps.filter((c) => c.nb === me.nb), services: ss, people: ps, ops: { ...base.ops, req: w.ops.req?.filter((x) => ids.has(x.pid)), sug: w.ops.sug?.filter((x) => x.nb === me.nb), ver: Object.fromEntries(Object.entries(w.ops.ver ?? {}).filter(([, x]) => ids.has(x.pid))) }, log: w.log.filter((l) => l.pid && ids.has(l.pid)), agg: { since: since(w), kept: memo("kept", () => keptAll(w)), "guests|": openGuests(w, new Set(ss.map((s) => s.id))) }, pals: memo(`pals|${ss[0]?.nb}|${ss.length}`, () => palsOf(w, ss)) };
    }
    case "provider": {
      const ss = w.services.filter((s) => s.provider === u.prov);
      const mine = new Set(ss.map((s) => s.id));
      const months = [monthStart(w.day), monthStart(monthStart(w.day) - 1)];
      const pays = new Map(months.map((m) => [m, memo(`pay|${u.prov}|${m}`, () => provPay(w, u.prov ?? "", m))]));
      // מפגש חסר שמעכב תשלום: צריך את מי שהיה רשום אז, גם אם עזב מאז
      const owed = [...pays.values()].flatMap((x) => (x as ProvPay).missing);
      const ps = w.people.flatMap((p): Person[] => {
        // כולל מי שעזב בשבוע האחרון: אפשר עדיין לדווח על מפגש שהיה בו
        const enr = p.enr.filter((e) => mine.has(e.svc) && (e.status === "active" || enrolled(e, w.day - 7) || owed.some((g) => g.svc === e.svc && enrolled(e, g.day))));
        if (!enr.length) return [];
        // המפעיל יודע רק שהאדם לא מגיע היום, לא למה
        const out = [w.day - 2, w.day - 1, w.day].filter((d) => away(p, d));
        const cut = out.length ? enr.map((e) => ({ ...e, att: [...e.att, ...out.filter((d) => !e.att.some((a) => a[0] === d)).map((d): [number, "cancelled"] => [d, "cancelled"])].sort((x, y) => x[0] - y[0]) })) : enr;
        const eids = new Set(enr.map((e) => e.id));
        return [{ id: p.id, first: p.first, last: p.last.slice(0, 1), g: p.g, age: 0, level: 1, nb: p.nb, comp: "", lang: "", mobility: "walk", alone: false, morning: false, goals: [], barriers: [], channel: "phone", joined: p.joined, lastContact: 0, tries: 0, enr: cut.map((e) => ({ ...e, note: undefined, why: undefined, sel: undefined, fb: undefined })), led: p.led.filter((l) => eids.has(l[2])), dismissed: {}, share: false, meas: [] }];
      });
      return { ...base, nbs: w.nbs.filter((n) => ss.some((s) => s.nb === n.id)), comps: [], services: ss, people: ps, ops: { ...base.ops, prov: w.ops.prov.filter((p) => p.name === u.prov), ses: sesOf(w, mine), asks: w.ops.asks?.filter((x) => mine.has(x.svc)) ?? [], adj: w.ops.adj?.filter((x) => x.prov === u.prov) ?? [], sug: w.ops.sug?.filter((x) => x.by === u.prov) ?? [] }, agg: { ...Object.fromEntries(months.map((m) => [`provpay|${u.prov}|${m}`, pays.get(m)])), [`chances|${u.prov}`]: chances(w, u.prov ?? ""), [`mine|${u.prov}`]: mineOf(w, u.prov ?? ""), [`offers|${u.prov}`]: offers(w, u.prov ?? "") } };
    }
    case "ops": {
      if (narrow(u)) {
        const req = u.prof ? (w.ops.req ?? []).filter((r) => r.at === "hq") : [];
        const ask = new Set(req.filter((r) => r.st === "open").map((r) => r.pid));
        const people = u.fin ? w.people.map((p) => slim(p, ask.has(p.id))) : w.people.filter((p) => ask.has(p.id)).map((p) => ({ ...slim(p, true), enr: [], led: [], sub: undefined }));
        return {
          ...base, nbs: u.admin ? w.nbs : u.fin || u.prof ? live(w) : [], services: u.fin || u.prof ? w.services : [], people, past: u.fin ? (w.past ?? []).map((p) => slim(p)) : [],
          ops: { ...base.ops, prov: u.fin ? w.ops.prov : u.admin ? w.ops.prov.map((p) => ({ id: p.id, name: p.name, docs: {} })) : [], pay: u.fin ? w.ops.pay : {}, req, sug: u.prof ? w.ops.sug : [], ...(u.fin ? { ses: w.ops.ses ?? {}, asks: w.ops.asks ?? [], adj: w.ops.adj ?? [], ver: w.ops.ver ?? {} } : {}) },
        };
      }
      const nbs = w.nbs.filter((n) => own(u, n.id));
      const ok = new Set(nbs.map((n) => n.id));
      const ps = w.people.filter((p) => ok.has(p.nb)).map((p) => ({ ...p, dismissed: {}, family: undefined, limit: undefined }));
      const past = (w.past ?? []).filter((p) => ok.has(p.nb)).map((p) => ({ ...p, dismissed: {}, family: undefined, limit: undefined }));
      const svcs = new Set(w.services.filter((s) => ok.has(s.nb)).map((s) => s.id));
      return { ...base, past, nbs, comps: w.comps.filter((c) => ok.has(c.nb)), services: w.services.filter((s) => ok.has(s.nb)), people: ps, log: w.log.filter((l) => !l.pid), ops: u.hq ? w.ops : { ...w.ops, pay: u.fin ? w.ops.pay : {}, noPay: !u.fin, ver: Object.fromEntries(Object.entries(w.ops.ver ?? {}).filter(([, x]) => svcs.has(x.svc))), batches: w.ops.batches.filter((b) => ok.has(b.nb)), req: w.ops.req?.filter((x) => ok.has(x.nb)), sug: w.ops.sug?.filter((x) => ok.has(x.nb)), comm: w.ops.comm?.filter((x) => ok.has(x.nb)), cases: w.ops.cases?.filter((x) => ok.has(x.nb)), left: w.ops.left?.filter((x) => ok.has(x.nb)), ses: sesOf(w, svcs), asks: w.ops.asks?.filter((x) => svcs.has(x.svc)) ?? [], adj: u.fin ? w.ops.adj ?? [] : [] }, agg: { since: since(w), "usage|": memo("usage", () => usage(w)) } };
    }
    case "state": {
      const mask = (n: number) => (n > 0 && n < SMALL ? 1 : n);
      const agg: Record<string, unknown> = {
        "field|": field(w).map(hide), "goals|": goals(w), "headline|": headline(w), "beforeAfter|": beforeAfter(w), "places|": places(w), "agents|": agents(w), "suppliers|": suppliers(w), "single|": single(w), "depend|": dependency(w),
        "byNb|": byNb(w).filter((b) => b.n >= SMALL || !b.n).map((b) => ({ ...b, low: mask(b.low), wait: mask(b.wait), late: mask(b.late) })),
        "supply|": supply(w).map((s) => ({ ...s, wait: mask(s.wait), asked: mask(s.asked) })),
        "trend|": trend(w), "needs|": needs(w), "change|": change(w), "usage|": usage(w), "kpis|": kpis(w), "levels|": levels(w), "breadth|": breadthOf(w), "routes|": routes(w), "stages|": stages(w), "fair|": fair(w), "ready|": ready(w), "overs|": overs(w).map((x) => ({ ...x, n: mask(x.n), came: x.n < SMALL ? 0 : x.came })), kept: keptAll(w),
      };
      for (const b of [null, ...BARRIER_IDS]) agg[`works|${b}`] = works(w, b).map((x) => (x.n < SMALL ? { ...x, n: 0, kept: 0, rate: 0, att: 0 } : x));
      for (const d of w.decisions) agg[`outcome|${d.id}`] = outcome(w, d);
      return { ...base, nbs: live(w), comps: [], services: w.services.filter((s) => s.status !== "draft"), decisions: w.decisions, asked: Object.fromEntries(Object.entries(w.asked).map(([k, n]) => [k, mask(n)])), log: w.log.filter((l) => l.kind === "decision" && !l.pid), agg };
    }
  }
}
/** האם פעולה יכולה לשנות משהו שהמשתמש רואה. חוסך רענון למי שהיא לא נוגעת אליו */
export function touches(w: World, u: User, a: Action): boolean {
  const p = "pid" in a ? w.people.find((x) => x.id === a.pid) : undefined;
  const ask = a.t === "fixset" ? w.ops.asks?.find((x) => x.id === a.id) : undefined;
  const sid = "svc" in a ? a.svc : a.t === "svcset" || a.t === "svcmove" ? a.id : ask?.svc;
  const s = sid ? w.services.find((x) => x.id === sid) : undefined;
  const k = a.t === "caseset" ? w.ops.cases?.find((x) => x.id === a.id) : undefined;
  const nb = k?.nb ?? p?.nb ?? s?.nb ?? ("nb" in a ? a.nb : undefined);
  if (!nb) return a.t === "nag" ? u.role === "ops" : a.t === "prov" || a.t === "provdoc" || a.t === "approve" || a.t === "transfer" || a.t === "fixset" || a.t === "pay" || a.t === "payref" ? u.role === "ops" || u.role === "provider" : true;
  switch (u.role) {
    case "citizen": return p ? p.id === u.pid : !!s && !!w.people.find((x) => x.id === u.pid)?.enr.some((e) => e.svc === s.id);
    case "companion": return w.comps.find((c) => c.id === u.comp)?.nb === nb;
    case "provider": return s ? s.provider === u.prov : !p || p.enr.some((e) => svcOf(w, e.svc)?.provider === u.prov);
    case "ops": return own(u, nb);
    case "state": return true;
  }
}
/** פרטי זיהוי ויצירת קשר, ששמורים בנפרד מהרישום */
export interface Identity {
  /** המזהה מקובץ הזכאות, או id: ומזהה פנימי למי שאין לו */
  ext: string;
  first?: string;
  last?: string;
  phone?: string;
  address?: string;
  /** null: איש הקשר הוסר */
  contact?: Contact | null;
  /** עדכון של אדם קיים: השדות שנשלחו מחליפים את הקודמים */
  over?: boolean;
}
export const key = (p: { id: string; ext?: string }) => p.ext ?? `id:${p.id}`;
/** פרטי זיהוי נשמרים בנפרד מהאירועים. כאן הם יורדים מהפעולה לפני שהיא נרשמת */
export function split(a: Action, w?: World): { a: Action; ids: Identity[] } {
  if (a.t === "import") {
    const ids: Identity[] = a.rows.map((r) => ({ ext: r.ext, first: r.first, last: r.last, phone: r.phone }));
    const upd = a.upd?.map((u) => {
      const { first, last, phone } = u;
      if (first !== undefined || last !== undefined || phone !== undefined) ids.push({ ext: u.ext, ...(first !== undefined ? { first } : {}), ...(last !== undefined ? { last } : {}), ...(phone !== undefined ? { phone } : {}), over: true });
      return { ...u, ...(first !== undefined ? { first: "" } : {}), ...(last !== undefined ? { last: "" } : {}), ...(phone !== undefined ? { phone: "" } : {}) };
    });
    return { a: { ...a, rows: a.rows.map((r) => ({ ...r, first: "", last: "", phone: "" })), ...(upd ? { upd } : {}) }, ids };
  }
  if (a.t !== "edit") return { a, ids: [] };
  const id: Identity = { ext: key(w!.people.find((p) => p.id === a.pid)!), over: true };
  const out = { ...a };
  if (a.phone !== undefined) { id.phone = a.phone; out.phone = ""; }
  if (a.address !== undefined) { id.address = a.address; out.address = ""; }
  if (a.contact !== undefined) { id.contact = a.contact.name ? a.contact : null; out.contact = { name: "", rel: "", phone: "" }; }
  return { a: out, ids: [id] };
}
export { svcOf, trailing };
