// התפעול: קליטה, צוות, מפעילים, תשלומים והקמת שכונה. הכול נגזר מאותם אירועים שהמסכים האחרים רואים.
import { tplBy } from "./catalog";
import { happened } from "./attendance";
import { applyMove } from "./move";
import { BASE, CAT_IDS, CATS, COST, FLOOR, T, TPL } from "./data";
import { away, correct, enrolled, sesKey, session } from "./attendance";
import { adjust, agreed, covered, settle, sign, total } from "./billing";
import { disputes, isHeld, vKey } from "./verify";
import { NOW, type Ctx } from "./version";
import { active, capOf, compNow, everyone, live, priceOf, ptsOf, recorded, runs, say, sessions, svcOf, tpl, isOff } from "./core";
import { CASE, cases, orders } from "./fit";
import { byNb, scale, supply } from "./metrics";
import { fund, outliers, reqs, reqText, sugs, sugType } from "./policy";
import { flag, REASON, workdays } from "./triage";
import type { Action, Cat, Check, Companion, DocId, Enrollment, Neighborhood, Payment, Person, Provider, Service, World, Adj } from "./types";
import { DOW, dm, hash, monthEnd, monthName, monthStart, num, pct, rel, wd } from "./util";

export const DOCS: Record<DocId, { name: string; why: string }> = {
  agreement: { name: "הסכם", why: "בלי הסכם אין בסיס לתשלום" },
  insurance: { name: "ביטוח", why: "אחריות כלפי משתתפים" },
  staff: { name: "אישורי צוות", why: "כשירות ומהימנות של מי שפוגש את האנשים" },
  access: { name: "נגישות", why: "המקום מתאים להליכון ולכיסא גלגלים" },
  training: { name: "הדרכה", why: "יודעים לדווח נוכחות ולזהות סימני מצוקה" },
};
export const DOC_IDS = Object.keys(DOCS) as DocId[];
/** כמה ימים לפני פקיעה מתחילים להתריע */
export const DOC_WARN = 30;
/** קבוצה נחשבת חצי ריקה מתחת לתפוסה הזאת, אחרי שהייתה לה תקופת התבססות */
export const LOW_FILL = 0.35;

export type DocState = "ok" | "soon" | "bad";
export const docState = (w: World, p: Provider, d: DocId): DocState => {
  const u = p.docs[d];
  return u === undefined || u < w.day ? "bad" : u <= w.day + DOC_WARN ? "soon" : "ok";
};
export const ready = (w: World, p: Provider) => DOC_IDS.every((d) => docState(w, p, d) !== "bad");
export const provOf = (w: World, name: string) => w.ops.prov.find((p) => p.name === name);

/** מפגשים שהתקיימו לפי הלוח, יש בהם רשומים, ואין עליהם דיווח */
export interface Gap {
  key: string;
  s: Service;
  day: number;
  n: number;
}
export function gaps(w: World, from = w.day - 7, to = w.day): Gap[] {
  const by = new Map<string, { p: Person; e: Enrollment }[]>();
  for (const p of everyone(w)) for (const e of p.enr) if (e.status === "active" || (e.end !== undefined && e.end >= from)) (by.get(e.svc) ?? by.set(e.svc, []).get(e.svc)!).push({ p, e });
  const out: Gap[] = [];
  for (const s of w.services) {
    if (!(runs(w, s) || s.next) || !s.hour) continue;
    // גם קבוצה שהוחלפה: מה שלא דווח לפני השינוי עדיין חסר
    for (const d of Array.from({ length: to - from }, (_, i) => from + i).filter((x) => happened(s, x))) {
      if (w.ops.ses?.[`${s.id}|${d}`]) continue;
      const xs = (by.get(s.id) ?? []).filter((x) => enrolled(x.e, d) && !away(x.p, d));
      if (xs.length && !xs.some((x) => x.e.att.some((a) => a[0] === d && a[1] !== "cancelled"))) out.push({ key: `gap|${s.id}|${d}`, s, day: d, n: xs.filter((x) => !recorded(x.e, d)).length });
    }
  }
  return out.filter((g) => g.n > 0);
}
export function roster(w: World) {
  const by = new Map<string, { p: Person; e: Enrollment }[]>();
  for (const p of w.people) for (const e of p.enr) if (e.status === "active") (by.get(e.svc) ?? by.set(e.svc, []).get(e.svc)!).push({ p, e });
  return by;
}

export interface Load {
  c: Companion;
  n: number;
  /** משקל לפי רמת סיעוד: רמה 3 דורשת בערך פי אחת וחצי זמן. הנחת עבודה, ניתנת לשינוי */
  weight: number;
  late: number;
  open: number;
  fresh: number;
  low: number;
}
/** משקל האדם בעומס: לפי רמה, ופחות למי שבניהול עצמאי אם נקבע משקל כזה */
export const weightOf = (w: World, p: Person) => (p.track?.k === "pause" ? 0 : ({ 1: 0.85, 2: 1, 3: w.rules.policy.w3 ?? 1.45 })[p.level] * (p.track ? (w.rules.policy.lightW ?? 1) : 1));
export function team(w: World, nb?: string): Load[] {
  const m = new Map<string, Load>(w.comps.filter((c) => !nb || c.nb === nb).map((c) => [c.id, { c, n: 0, weight: 0, late: 0, open: 0, fresh: 0, low: 0 }]));
  for (const p of w.people) {
    const own = m.get(p.comp);
    const x = m.get(compNow(w, p));
    if (own) {
      own.n++;
      own.weight += weightOf(w, p);
      if (!p.goals.length) own.fresh++;
    }
    const f = x && flag(w, p);
    if (!x || !f) continue;
    if (f.due <= w.day && REASON[f.r].tone !== "blue") x.open++;
    if (f.due < w.day && REASON[f.r].tone !== "blue") x.late++;
  }
  return [...m.values()];
}
export const unassigned = (w: World, nb?: string) => w.people.filter((p) => !p.comp && (!nb || p.nb === nb));

/** שיבוץ: כל אדם למלווה עם העומס המשוקלל הנמוך ביותר, קודם מי שדוברת את השפה ומי שלא בהיעדרות */
export function spread(w: World, people: Person[], only?: string[]): [string, string][] {
  const t = team(w).filter((x) => !x.c.away && (!only || only.includes(x.c.id)));
  const out: [string, string][] = [];
  for (const p of [...people].sort((a, b) => b.level - a.level)) {
    const xs = t.filter((x) => x.c.nb === p.nb);
    const x = xs.sort((a, b) => a.weight - b.weight)[0];
    if (!x) continue;
    x.weight += weightOf(w, p);
    x.n++;
    out.push([p.id, x.c.id]);
  }
  return out;
}
/** מי עדיף להעביר ממלווה עמוסה: מי שהקשר איתו הכי חדש ואין לו פנייה פתוחה */
export function movable(w: World, comp: string, k: number): Person[] {
  return w.people.filter((p) => p.comp === comp && !flag(w, p)).sort((a, b) => b.joined - a.joined).slice(0, k);
}

/** כמה הגעות, וכמה כסף */
export type Part = [n: number, sum: number];
/** full: מחיר מלא. part: הסל לא כיסה את הכול. late: ביטול מאוחר */
export interface PayDay { day: number; came: number; sum: number; full?: Part; part?: Part; late?: Part }
export interface PayLine { s: Service; sessions: number; came: number; missed: number; sum: number; gaps: number; days: PayDay[] }
export interface PayRow {
  prov: string;
  month: number;
  sessions: number;
  came: number;
  missed: number;
  /** סכום המפגשים שבהסכם */
  sum: number;
  /** מתוך הסכום: מה שמשלם תקציב הקהילה על הנחות */
  relief: number;
  /** מפגשים מחוץ לתקופת ההסכם. לא משולמים */
  excluded: number;
  outside: { svc: string; day: number; sum: number }[];
  /** זיכויים וחיובים מחודשים שכבר אושרו */
  adj: Adj[];
  /** מה לשלם */
  due: number;
  gaps: number;
  asks: number;
  noDocs: boolean;
  paid?: Payment;
  lines: PayLine[];
  /** מפגשים שמעוכבים עד להכרעה באימות. לא בסכום */
  held: { svc: string; day: number; sum: number }[];
}
/** בלי אישורי התשלום אי אפשר לדעת מה אושר, ולכן לא אומרים שמשהו מחכה */
export const seesPay = (w: World) => !w.ops.noPay;

/** חשבון שאושר: מוצג כמו שאושר, ולא מחושב מחדש */
function frozen(w: World, prov: string, month: number, paid: Payment): PayRow {
  const lines = paid.lines!.map((l): PayLine => ({ s: svcOf(w, l.svc), sessions: l.days.length, came: l.came, missed: l.missed, sum: l.sum, gaps: 0, days: l.days }));
  const n = (f: (l: PayLine) => number) => lines.reduce((a, l) => a + f(l), 0);
  return { prov, month, sessions: n((l) => l.sessions), came: n((l) => l.came), missed: n((l) => l.missed), sum: paid.base!, relief: paid.relief ?? 0, excluded: paid.excluded ?? 0, outside: paid.outside ?? [], held: (paid.held ?? []).filter((h) => isHeld(w, h.svc, h.day)), adj: paid.adj ?? [], due: paid.sum, gaps: 0, asks: 0, noDocs: false, paid, lines };
}

/** תשלום לפי נוכחות. מפגש בלי דיווח לא משולם, ומופיע כחריג עד שמדווחים */
export function payments(w: World, month: number, nb?: string): PayRow[] {
  const to = Math.min(monthEnd(month), w.day);
  const m = new Map<string, PayLine & { relief: number; by: Map<number, PayDay>; prov?: Provider }>();
  const xs = w.services.filter((s) => (!nb || s.nb === nb) && s.opened < to && s.status !== "draft");
  for (const s of xs) m.set(s.id, { s, sessions: 0, came: 0, missed: 0, sum: 0, gaps: 0, days: [], relief: 0, by: new Map(), prov: provOf(w, s.provider) });
  const outside = new Map<string, { svc: string; day: number; sum: number }>();
  const stop = new Set(disputes(w).map((x) => sesKey(x.svc, x.day)));
  const held = new Map<string, { svc: string; day: number; sum: number }>();
  const dayOf = (l: { by: Map<number, PayDay> }, d: number) => l.by.get(d) ?? l.by.set(d, { day: d, came: 0, sum: 0 }).get(d)!;
  /** מה קרה להרשמה ביום אחד: הגיעו או לא, וכמה ירד */
  interface Cell { eid: string; d: number; pts: number; sub: number; came: boolean }
  /** כסף של מפגש: לשורה אם יש הסכם ביום הזה, ואחרת לרשימה הנפרדת */
  const put = (id: string, c: Cell) => {
    const l = m.get(id);
    if (!l) return;
    const n = c.pts + c.sub;
    if (!covered(l.prov, c.d)) {
      if (!n) return;
      const k = `${id}|${c.d}`;
      const x = outside.get(k) ?? outside.set(k, { svc: id, day: c.d, sum: 0 }).get(k)!;
      x.sum += n;
      return;
    }
    if (stop.has(sesKey(id, c.d))) {
      const x = held.get(sesKey(id, c.d)) ?? held.set(sesKey(id, c.d), { svc: id, day: c.d, sum: 0 }).get(sesKey(id, c.d))!;
      x.sum += n;
      return;
    }
    l.sum += n;
    l.relief += c.sub;
    const day = dayOf(l, c.d);
    day.sum += n;
    if (!c.came && !n) return;
    const kind = !c.came ? "late" : c.pts >= (w.ops.ses?.[sesKey(id, c.d)]?.price ?? ptsOf(l.s)) ? "full" : "part";
    const [k, sum] = day[kind] ?? [0, 0];
    day[kind] = [k + 1, sum + n];
  };
  for (const p of everyone(w)) {
    const own = new Map<string, string>();
    const cells = new Map<string, Cell>();
    const cell = (eid: string, d: number) => cells.get(`${eid}|${d}`) ?? cells.set(`${eid}|${d}`, { eid, d, pts: 0, sub: 0, came: false }).get(`${eid}|${d}`)!;
    for (const e of p.enr) {
      own.set(e.id, e.svc);
      const l = m.get(e.svc);
      if (!l) continue;
      for (const [d, k] of e.att) if (d >= month && d < to && (k === "came" || k === "missed") && !stop.has(sesKey(e.svc, d))) {
        const x = dayOf(l, d);
        if (k === "came") { l.came++; x.came++; cell(e.id, d).came = true; }
        else l.missed++;
      }
    }
    for (let i = p.led.length - 1; i >= 0 && p.led[i]![0] >= month; i--) { const l = p.led[i]!; if (l[0] < to) cell(l[2], l[0]).pts += l[1]; }
    for (const l of p.sub ?? []) if (l[0] >= month && l[0] < to) cell(l[2], l[0]).sub += l[1];
    for (const c of cells.values()) put(own.get(c.eid) ?? "", c);
  }
  for (const g of gaps(w, month, to)) { const l = m.get(g.s.id); if (l) l.gaps++; }
  const out = new Map<string, PayRow>();
  const row = (prov: string) => out.get(prov) ?? out.set(prov, { prov, month, sessions: 0, came: 0, missed: 0, sum: 0, relief: 0, excluded: 0, outside: [], adj: [], due: 0, gaps: 0, asks: 0, noDocs: false, lines: [], held: [], paid: w.ops.pay[`${month}|${prov}`] }).get(prov)!;
  for (const l of m.values()) {
    const { relief, by, prov: _, ...line } = l;
    line.days = [...by.values()].sort((a, b) => a.day - b.day);
    line.sessions = line.days.length;
    const out1 = [...outside.values()].filter((x) => x.svc === l.s.id);
    const held1 = [...held.values()].filter((x) => x.svc === l.s.id);
    if (!(l.came || l.gaps || l.sum || out1.length || held1.length)) continue;
    const r = row(l.s.provider);
    r.sessions += line.sessions; r.came += l.came; r.missed += l.missed; r.sum += l.sum; r.relief += relief; r.gaps += l.gaps;
    r.outside.push(...out1.sort((a, b) => a.day - b.day));
    r.held.push(...held1.sort((a, b) => a.day - b.day));
    r.lines.push(line);
  }
  // זיכוי או חיוב פתוח נבלע בחשבון הבא שמאשרים
  for (const a of w.ops.adj ?? []) if (a.used === undefined && a.month < month && (!nb || !a.svc || m.has(a.svc))) row(a.prov).adj.push(a);
  // אישור של חודש שאין בו כבר שורות עדיין מוצג
  if (!nb) for (const [k, x] of Object.entries(w.ops.pay)) if (x.lines && k.startsWith(`${month}|`)) row(k.slice(k.indexOf("|") + 1));
  const mine = new Map(w.services.map((s) => [s.id, s.provider]));
  return [...out.values()].map((r) => {
    if (r.paid?.lines && !nb) return frozen(w, r.prov, month, r.paid);
    r.excluded = r.outside.reduce((a, x) => a + x.sum, 0);
    r.due = r.paid && !r.paid.lines ? r.paid.sum : Math.max(0, r.sum + r.adj.reduce((a, x) => a + x.sum, 0));
    r.asks = (w.ops.asks ?? []).filter((a) => a.st === "open" && a.day >= month && a.day < monthEnd(month) && mine.get(a.svc) === r.prov).length;
    const p = provOf(w, r.prov);
    r.noDocs = !p || !agreed(p) || (!r.sum && r.excluded > 0 && !r.adj.length);
    return r;
  }).sort((a, b) => b.sum - a.sum);
}
/** מה שהמפעיל רואה על התשלום של החודש: סכומים בלבד, כולל מה ששילם תקציב הקהילה, בלי לומר על מי */
export interface ProvPay { paid?: Payment; /** מפגשים בלי דיווח, שבגללם החשבון מעוכב */ missing: { svc: string; day: number }[]; gaps: number; due: number; excluded: number; outside: PayRow["outside"]; held: PayRow["held"]; adj: Adj[]; lines: { id: string; came: number; missed: number; sum: number }[] }
export function provPay(w: World, prov: string, month: number): ProvPay {
  const ready = w.agg?.[`provpay|${prov}|${month}`] as ProvPay | undefined;
  if (ready) return ready;
  const r = payments(w, month).find((x) => x.prov === prov);
  const paid = r?.paid && { sum: r.paid.sum, day: r.paid.day, by: "", st: r.paid.st, ref: r.paid.ref };
  const missing = !r || (r.paid && r.paid.st !== "failed") ? [] : gaps(w, month, Math.min(monthEnd(month), w.day)).filter((g) => g.s.provider === prov).map((g) => ({ svc: g.s.id, day: g.day })).sort((a, b) => a.day - b.day);
  return { paid, missing, gaps: r?.gaps ?? 0, due: r?.due ?? 0, excluded: r?.excluded ?? 0, outside: r?.outside ?? [], held: r?.held ?? [], adj: r?.adj ?? [], lines: (r?.lines ?? []).map((l) => ({ id: l.s.id, came: l.came, missed: l.missed, sum: l.sum })) };
}
export const payBlock = (r: PayRow, closed: boolean) =>
  r.paid && r.paid.st !== "failed" ? ""
  : !closed ? "החודש עוד פתוח"
  : r.gaps ? `חסר דיווח על ${r.gaps === 1 ? "מפגש אחד" : `${r.gaps} מפגשים`}`
  : r.asks ? (r.asks === 1 ? "יש בקשת תיקון פתוחה" : `יש ${r.asks} בקשות תיקון פתוחות`)
  : r.noDocs ? "ההסכם לא בתוקף" : "";

/** אישור חשבון: מקפיא את השורות, בולע זיכויים, ויתרה שלילית עוברת הלאה */
export function approveRow(w: World, r: PayRow, by: string) {
  const key = `${r.month}|${r.prov}`;
  const old = w.ops.pay[key];
  // אחרי שהעברה חזרה מאשרים שוב את אותו חשבון בדיוק
  if (old) { old.by = by; old.day = w.day; delete old.st; delete old.ref; delete old.refBy; return; }
  const all = r.sum + r.adj.reduce((a, x) => a + x.sum, 0);
  w.ops.pay[key] = {
    sum: r.due, day: w.day, by, base: r.sum, relief: r.relief, excluded: r.excluded, outside: r.outside, adj: r.adj.map((x) => ({ ...x })),
    ...(r.held.length ? { held: r.held.map((x) => ({ ...x })) } : {}),
    lines: r.lines.map((l) => ({ svc: l.s.id, came: l.came, missed: l.missed, sum: l.sum, days: l.days })),
  };
  for (const x of r.adj) x.used = r.month;
  if (all < 0) (w.ops.adj ??= []).push({ id: `a${++w.seq}`, prov: r.prov, month: r.month, svc: "", day: r.month, sum: all, at: w.day });
}

export interface Fill {
  s: Service;
  fill: number;
  wait: number;
  rep: number;
  off: number;
}
export function groups(w: World, nb?: string): Fill[] {
  const wait = new Map<string, number>();
  const held = new Map<string, Set<number>>();
  const off = new Map<string, Set<number>>();
  for (const p of w.people) for (const e of p.enr) {
    if (e.status === "wait") wait.set(e.svc, (wait.get(e.svc) ?? 0) + 1);
    for (let i = e.att.length - 1; i >= 0 && e.att[i]![0] >= w.day - 28; i--) {
      const [d, k] = e.att[i]!;
      if (k === "cancelled") continue;
      const m = k === "provider" ? off : held;
      (m.get(e.svc) ?? m.set(e.svc, new Set()).get(e.svc)!).add(d);
    }
  }
  const g = new Map<string, number>();
  for (const x of gaps(w, w.day - 28)) g.set(x.s.id, (g.get(x.s.id) ?? 0) + 1);
  return w.services.filter((s) => (!nb || s.nb === nb) && s.status !== "closed").map((s) => {
    const h = held.get(s.id)?.size ?? 0, o = off.get(s.id)?.size ?? 0, x = g.get(s.id) ?? 0;
    return { s, fill: tpl(s).kind === "product" ? 1 : s.taken / capOf(s), wait: wait.get(s.id) ?? 0, rep: h + o + x ? (h + o) / (h + o + x) : 1, off: h + o ? o / (h + o) : 0 };
  });
}

/** תוכנית לשכונה חדשה, מאותו חישוב של מסך ההרחבה */
export function plan(w: World, n: number, opens: number) {
  const s = scale(w, { people: n, ratio: w.rules.caseload, util: w.rules.target, hire: 1 });
  return { comps: s.comps, cats: s.cats.map((c) => ({ c: c.c, need: Math.max(FLOOR, c.need) })), cost: s.cost.used + s.cost.companion + s.cost.community + s.cost.overhead, weeks: Math.max(0, Math.round((opens - w.day) / 7)) };
}
export interface Gate {
  k: string;
  name: string;
  owner: string;
  /** כמה ימים לפני הפתיחה זה צריך להיות סגור */
  before: number;
  done: boolean;
  now: string;
  go?: string;
  manual?: boolean;
}
/** התנאים לפתיחת שכונה. מה שאפשר לחשב, מחושב. השאר מאושר בידי בעל התפקיד ונרשם. */
export function gates(w: World, nb: Neighborhood): Gate[] {
  const pl = plan(w, nb.n, nb.setup?.opens ?? w.day);
  const comps = w.comps.filter((c) => c.nb === nb.id).length;
  const ss = w.services.filter((s) => s.nb === nb.id && s.status !== "closed");
  const kinds = (c: Cat) => new Set(ss.filter((s) => tpl(s).cat === c && BASE(tpl(s))).map((s) => s.tpl)).size;
  const miss = CAT_IDS.filter((c) => kinds(c) < FLOOR);
  const names = [...new Set(ss.map((s) => s.provider))];
  const bad = names.filter((x) => { const p = provOf(w, x); return !p || !ready(w, p); });
  const ps = w.people.filter((p) => p.nb === nb.id);
  const free = ps.filter((p) => !p.comp).length;
  const c = nb.setup?.checks ?? {};
  const man = (k: string, name: string, owner: string, before: number, todo: string): Gate => ({ k, name, owner, before, manual: true, done: c[k] !== undefined, now: c[k] !== undefined ? `אושר ${rel(c[k]!, w.day)}` : todo });
  return [
    man("deal", "הסכם עם הרשות המקומית", "מטה", 56, "חתימה על תפקידים, תקציב ודיווח"),
    man("privacy", "אישור פרטיות ואבטחת מידע", "ממונה פרטיות", 42, "מסמך השפעה, הרשאות ותקופת שמירה"),
    { k: "team", name: "צוות ליווי", owner: "רכז השכונה", before: 28, done: comps >= pl.comps, now: `${comps} מתוך ${pl.comps} מלוות`, go: `team_${nb.id}` },
    { k: "supply", name: "היצע שירותים", owner: "רכז השכונה", before: 21, done: !miss.length, now: miss.length ? `חסר: ${miss.map((x) => CATS[x].short).join(", ")}` : `${ss.length} שירותים, מינימום בכל תחום`, go: `services_${nb.id}` },
    { k: "prov", name: "מפעילים מאושרים", owner: "רכז השכונה", before: 14, done: names.length > 0 && !bad.length, now: !names.length ? "עוד לא נבחרו מפעילים" : bad.length ? `חסרים מסמכים: ${bad.slice(0, 2).join(", ")}${bad.length > 2 ? ` ועוד ${bad.length - 2}` : ""}` : `${names.length} מפעילים, כל המסמכים בתוקף`, go: `services_${nb.id}` },
    { k: "people", name: "זכאים נקלטו ושובצו", owner: "מטה ורכז", before: 14, done: ps.length >= nb.n * 0.5 && !free, now: `${num(ps.length)} מתוך ${num(nb.n)} נקלטו${free ? `, ${free} בלי מלווה` : ""}. לפתיחה צריך חצי`, go: `intake_${nb.id}` },
    man("train", "הדרכת מלוות ומפעילים", "רכז השכונה", 7, "יום הדרכה ותרגול על נתונים בדויים"),
    man("drill", "יום תרגול מלא", "רכז השכונה", 3, "הרשמה, נוכחות, אי הגעה, תקלה, תשלום"),
  ];
}

export type JobKind = "verify" | "req" | "sug" | "price" | "fund" | "back" | "gap" | "assign" | "late" | "load" | "doc" | "empty" | "pay" | "setup" | "measure" | "case" | "order" | "fix";
export interface Job {
  key: string;
  kind: JobKind;
  nb?: string;
  /** 0 היום, 1 השבוע */
  when: 0 | 1;
  size: number;
  title: string;
  why: string;
  nag?: { who: string; text: string };
  sent?: number;
  go?: string;
  goText?: string;
  svc?: string;
  day?: number;
  case?: string;
  /** בקשת תיקון נוכחות */
  ask?: string;
  /** אי התאמה באימות */
  check?: Check;
  /** האדם שהמשימה עליו, לאישור אספקה */
  at?: { pid: string; eid: string };
}
/** סדר היום של מי שמנהל את השטח. משימה נעלמת כשהסיבה שלה נפתרת, לא כשמסמנים אותה */
export function jobs(w: World, nb?: string): Job[] {
  const out: Job[] = [];
  const nm = (id: string) => w.nbs.find((n) => n.id === id)!.name;
  const inNb = (id: string) => !nb || nb === id;
  for (const g of gaps(w)) if (inNb(g.s.nb)) {
    const t = tpl(g.s);
    out.push({ key: g.key, kind: "gap", nb: g.s.nb, when: w.day - g.day >= 1 ? 0 : 1, size: 50 + g.n, title: `לא דווחה נוכחות: ${t.short}, ${nm(g.s.nb)}`, why: `${rel(g.day, w.day)} ב-${g.s.hour}, ${g.n} רשומים, ${g.s.provider}. עד הדיווח אין תשלום, ומלווה לא יודעת מי לא הגיע.`, nag: { who: g.s.provider, text: `חסר דיווח נוכחות ל${t.name}, ${dm(g.day)}` }, sent: w.ops.nag[g.key], svc: g.s.id, day: g.day });
  }
  for (const c of cases(w, nb)) {
    const p = c.pid ? w.people.find((x) => x.id === c.pid) : undefined;
    const s = c.svc ? w.services.find((x) => x.id === c.svc) : undefined;
    const u = CASE[c.k].urgent;
    out.push({ key: `case|${c.id}`, case: c.id, kind: "case", nb: c.nb, when: 0, size: (u ? 200 : 72) + w.day - c.day, title: `${CASE[c.k].name}: ${[p && `${p.first} ${p.last[0] ?? ""}`, nm(c.nb)].filter(Boolean).join(", ")}`, why: `${s ? `${tpl(s).short}, ${s.provider}. ` : ""}דווח ${rel(c.day, w.day)} על ידי ${c.by === "citizen" ? "האדם" : c.by === "companion" ? "המלווה" : c.by === "provider" ? "המפעיל" : "הרכז"}. ${u ? "כל עוד זה פתוח, לא מרחיבים לשכונה הבאה." : "גם המלווה קיבלה בקשה להתקשר."}` });
  }
  for (const x of orders(w, (s) => inNb(s.nb))) if (w.day - x.e.order! >= 7) out.push({ key: `order|${x.e.id}`, kind: "order", nb: x.s.nb, when: w.day - x.e.order! >= 10 ? 0 : 1, size: 28 + w.day - x.e.order!, title: `לא סופק: ${tpl(x.s).short}, ${nm(x.s.nb)}`, why: `הוזמן ${rel(x.e.order!, w.day)} אצל ${x.s.provider}. לא ירדו נקודות ולא משלמים עד האספקה.`, at: { pid: x.p.id, eid: x.e.id }, nag: { who: x.s.provider, text: `הזמנה מחכה לאספקה: ${tpl(x.s).name}` }, sent: w.ops.nag[`order|${x.e.id}`] });
  for (const r of reqs(w, nb)) {
    const p = w.people.find((x) => x.id === r.pid);
    if (p) out.push({ key: `req|${r.id}`, kind: "req", nb: r.nb, when: 0, size: 70 + w.day - r.day, title: `${reqText(r)}: ${p.first} ${p.last[0] ?? ""}, ${nm(r.nb)}`, why: `${r.why}. נשלח ${rel(r.day, w.day)}. ${r.at === "hq" ? "בסמכות הרמה הארצית" : "בסמכות הרכז"}.`, go: `asks_${r.nb}`, goText: "להחליט" });
  }
  for (const x of sugs(w, nb)) {
    const max = w.rules.policy.sugDays;
    out.push({ key: `sug|${x.id}`, kind: "sug", nb: x.nb, when: max !== null && w.day - x.day >= max - 5 ? 0 : 1, size: 30 + w.day - x.day, title: `הצעה מהשטח: ${x.name}, ${nm(x.nb)}`, why: `${sugType(x)}. ${x.note}. נשלח ${rel(x.day, w.day)}${x.st === "committee" ? ", מחכה לוועדת הסל" : max !== null ? `, תשובה עד ${dm(x.day + max)}` : ""}.`, go: `asks_${x.nb}`, goText: "לבדוק" });
  }
  for (const x of outliers(w)) if (inNb(x.s.nb)) out.push({ key: `price|${x.s.id}`, kind: "price", nb: x.s.nb, when: 1, size: 22, title: `מחיר חריג: ${tpl(x.s).short}, ${nm(x.s.nb)}`, why: `${x.s.provider} גובים ${priceOf(x.s)} ₪, ${pct(x.over)} מעל המחיר המקובל ברשות (${x.ref} ₪).`, go: `services_${x.s.nb}`, goText: "לקבוצה" });
  for (const n of live(w)) if (inNb(n.id)) { const f = fund(w, n.id); if (f.total && f.free < f.total * 0.1) out.push({ key: `fund|${n.id}`, kind: "fund", nb: n.id, when: 1, size: 24, title: `תקציב הקהילה של ${n.name} כמעט נגמר`, why: `נשארו ${num(f.free)} ₪ מתוך ${num(f.total)} ₪ החודש.`, go: `asks_${n.id}`, goText: "לתקציב" }); }
  if (!nb) for (const [k, x] of Object.entries(w.ops.pay)) if (x.st === "failed") out.push({ key: `back|${k}`, kind: "back", when: 0, size: 65, title: `תשלום חזר: ${k.split("|")[1]}`, why: `${num(x.sum)} ₪. ${x.ref ?? ""}`.trim() + ". צריך לתקן ולאשר שוב.", go: "pay", goText: "לתשלומים" });
  for (const n of w.nbs) {
    if (!inNb(n.id) || n.setup) continue;
    const xs = unassigned(w, n.id);
    if (xs.length) out.push({ key: `assign|${n.id}`, kind: "assign", nb: n.id, when: 0, size: 90 + xs.length, title: `${xs.length} אנשים ב${n.name} בלי מלווה`, why: `${xs.some((p) => p.goals.length) ? "המלווה שלהם סיימה" : `נקלטו ${rel(Math.min(...xs.map((p) => p.joined)), w.day)}`}. שיחה ראשונה צריכה להתקיים תוך ${w.rules.sla} ימי עבודה.`, go: `intake_${n.id}`, goText: "לשבץ" });
  }
  const ts = team(w).filter((x) => inNb(x.c.nb) && live(w).some((n) => n.id === x.c.nb));
  for (const x of ts) {
    if (x.late >= 5) out.push({ key: `late|${x.c.id}`, kind: "late", nb: x.c.nb, when: 0, size: 30 + x.late * 3, title: `${x.c.name}, ${nm(x.c.nb)}: ${x.late} פניות עברו את המועד`, why: `${x.n} אנשים בליווי, התקן ${w.rules.caseload}. ${x.open} פניות פתוחות להיום.`, go: `team_${x.c.nb}`, goText: "לאזן עומס" });
    else if (x.n > w.rules.caseload) out.push({ key: `load|${x.c.id}`, kind: "load", nb: x.c.nb, when: 1, size: 20 + x.n - w.rules.caseload, title: `${x.c.name}, ${nm(x.c.nb)}: ${x.n} אנשים, מעל התקן`, why: `התקן ${w.rules.caseload}. עוד אין איחורים.`, go: `team_${x.c.nb}`, goText: "לאזן עומס" });
  }
  for (const p of w.ops.prov) {
    const ss = w.services.filter((s) => s.provider === p.name && !s.status && inNb(s.nb));
    if (!ss.length) continue;
    const people = new Set(w.people.flatMap((q) => (active(q).some((e) => ss.some((s) => s.id === e.svc)) ? [q.id] : []))).size;
    for (const d of DOC_IDS) {
      const st = docState(w, p, d);
      if (st === "ok") continue;
      const u = p.docs[d];
      out.push({ key: `doc|${p.id}|${d}`, kind: "doc", when: st === "bad" ? 0 : 1, size: st === "bad" ? 80 : 25 - (u! - w.day) / 3, title: st === "bad" ? `${p.name}: ${DOCS[d].name} ${u === undefined ? "חסר" : "לא בתוקף"}` : `${p.name}: ${DOCS[d].name} בתוקף עד ${dm(u!)}`, why: `${DOCS[d].why}. ${ss.length === 1 ? "קבוצה אחת" : `${ss.length} קבוצות`}, ${num(people)} אנשים.`, nag: { who: p.name, text: `נדרש ${DOCS[d].name} מעודכן` }, sent: w.ops.nag[`doc|${p.id}|${d}`], go: `services_prov`, goText: "למפעיל" });
    }
  }
  for (const g of groups(w)) if (inNb(g.s.nb) && runs(w, g.s) && ["group", "small"].includes(tpl(g.s).kind) && g.fill < LOW_FILL && w.day - g.s.opened > 42)
    out.push({ key: `empty|${g.s.id}`, kind: "empty", nb: g.s.nb, when: 1, size: 12 + (LOW_FILL - g.fill) * 20, title: `${tpl(g.s).short}, ${nm(g.s.nb)}: ${pct(g.fill)} תפוסה`, why: `${g.s.taken} רשומים מתוך ${capOf(g.s)}. אפשר לשנות שעה, לצרף לקבוצה אחרת או לסגור.`, go: `services_${g.s.nb}`, goText: "לקבוצה" });
  const pm = monthStart(monthStart(w.day) - 1);
  const pr = payments(w, pm, nb).filter((r) => !r.paid || r.paid.st === "failed");
  if (pr.length && !nb && seesPay(w)) { const stuck = pr.filter((r) => payBlock(r, true)).length; out.push({ key: `pay|${pm}`, kind: "pay", when: 0, size: 60, title: `תשלומי ${monthName(pm)}: ${pr.length === 1 ? "מפעיל אחד מחכה" : `${pr.length} מפעילים מחכים`} לאישור`, why: `${num(pr.reduce((a, r) => a + r.sum, 0))} ₪${stuck ? `. ${stuck === 1 ? "אחד" : stuck} עם חריג שצריך לסגור קודם` : ""}.`, go: "pay", goText: "לתשלומים" }); }
  for (const n of w.nbs) if (n.setup && inNb(n.id)) {
    const g = gates(w, n).filter((x) => !x.done);
    const lateG = g.filter((x) => n.setup!.opens - x.before < w.day);
    if (lateG.length) out.push({ key: `setup|${n.id}`, kind: "setup", nb: n.id, when: 0, size: 55, title: `הקמת ${n.name}: ${lateG[0]!.name} באיחור`, why: `${lateG[0]!.now}. היה צריך להיסגר עד ${dm(n.setup.opens - lateG[0]!.before)} כדי לפתוח ב-${dm(n.setup.opens)}.`, go: `launch_${n.id}`, goText: "להקמה" });
  }
  const un = live(w).filter((n) => inNb(n.id)).map((n) => ({ n, k: w.people.filter((p) => p.nb === n.id && p.comp && p.goals.length && w.day - p.joined >= 14 && !p.meas.length).length })).filter((x) => x.k).sort((x, y) => y.k - x.k);
  const tot = un.reduce((x, y) => x + y.k, 0);
  if (tot >= 5) out.push({ key: "measure", kind: "measure", nb, when: 1, size: 18, title: `${tot} אנשים בלי מדידת כניסה`, why: `${un.slice(0, 3).map((x) => `${x.n.name} ${x.k}`).join(", ")}. בלי נקודת התחלה אי אפשר להראות תוצאה.`, go: `team${nb ? `_${nb}` : ""}`, goText: "לצוות" });
  for (const x of disputes(w)) {
    const s = w.services.find((y) => y.id === x.svc);
    if (!s || !inNb(s.nb)) continue;
    const p = w.people.find((y) => y.id === x.pid);
    out.push({ key: `verify|${vKey(x.svc, x.day, x.eid)}`, kind: "verify", nb: s.nb, when: 0, size: 75, check: x, svc: x.svc, day: x.day, title: `אי התאמה באימות: ${tpl(s).short}, ${nm(s.nb)}`, why: `${dm(x.day)}: ${p ? `${p.first} ${p.last.slice(0, 1)}` : "אדם ברשימה"} ${p ? say(p, "רשום שהגיע, ולפי הבדיקה לא היה", "רשומה שהגיעה, ולפי הבדיקה לא הייתה") : "לא היה לפי הבדיקה"}. המפגש לא משולם עד שמכריעים.` });
  }
  for (const x of w.ops.asks ?? []) {
    const s = x.st === "open" ? w.services.find((y) => y.id === x.svc) : undefined;
    if (!s || !inNb(s.nb)) continue;
    const r = session(w, x.svc, x.day);
    out.push({ key: `fix|${x.id}`, kind: "fix", nb: s.nb, when: 0, size: 70, ask: x.id, svc: x.svc, day: x.day, title: `${r ? "בקשת תיקון נוכחות" : "בקשה לדווח באיחור"}: ${tpl(s).short}, ${nm(s.nb)}`, why: `${dm(x.day)}: ${r ? `${r.came.length} הגיעו` : "לא דווח"}, ומבקשים לרשום ${x.came.length} הגיעו. ${s.provider}: ${x.why}` });
  }
  // כשסוכן העדכון כבוי אין תזכורות לספקים. מה שדחוף נשאר ברשימה
  const list = isOff(w, "update") ? out.filter((j) => !(j.kind === "doc" && j.when === 1)).map((j) => ({ ...j, nag: undefined })) : out;
  return list.sort((a, b) => a.when - b.when || b.size - a.size);
}

/** הפעולות של התפעול. מחזיר טקסט ליומן, או ריק אם הפעולה לא חוקית */
export function applyOps(w: World, a: Action, ctx: Ctx = NOW): string | null {
  const nm = (id: string) => w.nbs.find((n) => n.id === id)?.name ?? id;
  switch (a.t) {
    case "import": {
      const nb = w.nbs.find((n) => n.id === a.nb);
      if (!nb) return "";
      const have = new Set(w.people.map((p) => p.ext).filter(Boolean));
      const rows = a.rows.filter((r) => !have.has(r.ext));
      for (const r of rows)
        w.people.push({
          id: `${nb.id}-n${++w.seq}`, ext: r.ext, first: r.first, last: r.last, g: r.g, age: r.age, level: r.level, nb: nb.id, comp: "", lang: r.lang, mobility: r.mobility, alone: r.alone, morning: true, goals: [], barriers: [],
          channel: "phone", phone: r.phone, joined: nb.setup ? 1e6 : w.day, lastContact: w.day, tries: 0, enr: [], led: [], dismissed: {}, share: false, meas: [],
        });
      w.ops.batches.push({ day: w.day, nb: nb.id, file: a.file, ok: rows.length, bad: a.bad });
      return `נקלט קובץ זכאות ל${nb.name}: ${rows.length} אנשים${a.upd?.length ? `, ${a.upd.length} שינויי זכאות` : ""}${a.bad ? `, ${a.bad} שורות הוחזרו לתיקון` : ""}`;
    }
    case "assign": {
      let k = 0;
      const to = new Set<string>();
      for (const [pid, c] of a.moves) {
        const p = w.people.find((x) => x.id === pid);
        const x = w.comps.find((y) => y.id === c);
        if (!p || !x || x.nb !== p.nb) continue;
        p.comp = c;
        p.assigned = w.day;
        to.add(x.name);
        k++;
      }
      return k ? `${k === 1 ? "אדם אחד שובץ" : `${k} אנשים שובצו`} ל${[...to].join(", ")}` : "";
    }
    case "compadd":
      w.comps.push({ id: `${a.nb}-c${++w.seq}`, name: a.name, nb: a.nb, from: w.day });
      return `${a.name} נוספה לצוות של ${nm(a.nb)}`;
    case "away": {
      const c = w.comps.find((x) => x.id === a.comp);
      const v = w.comps.find((x) => x.id === a.cover);
      if (!c || !v || c === v) return "";
      c.away = { until: a.until, cover: a.cover };
      return `${c.name} בהיעדרות עד ${dm(a.until)}. ${v.name} מחליפה`;
    }
    case "back": {
      const c = w.comps.find((x) => x.id === a.comp);
      if (!c?.away) return "";
      c.away = undefined;
      return `${c.name} חזרה לעבודה`;
    }
    case "compend": {
      const c = w.comps.find((x) => x.id === a.comp);
      if (!c) return "";
      const n = w.people.filter((p) => p.comp === c.id);
      for (const p of n) p.comp = "";
      for (const o of w.comps) if (o.away?.cover === c.id) o.away = undefined;
      w.comps = w.comps.filter((x) => x !== c);
      (w.ops.left ??= []).push({ name: c.name, nb: c.nb, from: c.from ?? w.day, day: w.day });
      return `${c.name} סיימה לעבוד. ${n.length} אנשים מחכים לשיבוץ`;
    }
    case "payref": {
      const x = w.ops.pay[`${a.month}|${a.prov}`];
      if (!x || x.st === "paid" || !a.ref.trim()) return "";
      x.st = a.ok ? "paid" : "failed";
      x.ref = a.ref.trim();
      return a.ok ? `${a.prov}: התשלום בוצע, אסמכתה ${x.ref}` : `${a.prov}: התשלום חזר. ${x.ref}`;
    }
    case "transfer": {
      const x = w.ops.pay[`${a.month}|${a.prov}`]!;
      x.st = a.ok ? "paid" : "failed";
      x.ref = a.ref.trim();
      x.refBy = ctx.by;
      return a.ok ? `${a.prov}: התשלום בוצע, אסמכתה ${x.ref}` : `${a.prov}: התשלום חזר. ${x.ref}`;
    }
    case "verify": {
      (w.ops.ver ??= {})[vKey(a.svc, a.day, a.eid)] = { svc: a.svc, day: a.day, pid: a.pid, eid: a.eid, came: a.came, by: ctx.by, at: w.day };
      return a.came ? "האימות נרשם" : "אי התאמה נרשמה ועברה לרכזת";
    }
    case "verifyset": {
      const x = w.ops.ver![vKey(a.svc, a.day, a.eid)]!;
      const paid = w.ops.pay[`${monthStart(a.day)}|${svcOf(w, a.svc).provider}`];
      const owed = !!paid?.held?.some((h) => h.svc === a.svc && h.day === a.day);
      const drop = () => {
        const r = session(w, a.svc, a.day)!;
        const came = r.came.filter((eid) => eid !== a.eid);
        if (came.length !== r.came.length) correct(w, a.svc, a.day, { n: came.length + r.guests, came, guests: r.guests }, ctx.by, a.why);
      };
      // כל עוד המפגש מעוכב ולא שולם, התיקון לא יוצר זיכוי. כשההכרעה האחרונה נופלת, המפגש כולו עובר לחשבון הבא
      if (a.res === "removed") owed ? drop() : settle(w, a.svc, a.day, drop);
      x.res = a.res;
      x.resBy = ctx.by;
      x.why = a.why;
      if (owed && !isHeld(w, a.svc, a.day) && covered(provOf(w, svcOf(w, a.svc).provider), a.day)) adjust(w, a.svc, a.day, total(w, a.svc, a.day));
      return a.res === "removed" ? "ההגעה הוסרה" : "ההגעה נשארת";
    }
    case "approve": {
      const r = payments(w, a.month).find((x) => x.prov === a.prov)!;
      approveRow(w, r, ctx.by);
      return `אושר תשלום ${monthName(a.month)}: ${a.prov}, ${num(r.due)} ₪`;
    }
    case "prov":
      if (provOf(w, a.name)) return "";
      w.ops.prov.push({ id: `v${++w.seq}`, name: a.name, docs: {} });
      return `נוסף מפעיל: ${a.name}`;
    case "provdoc": {
      const p = w.ops.prov.find((x) => x.id === a.id);
      if (!p) return "";
      if (a.doc === "agreement" && ctx.engine >= 2) sign(p, a.until, w.day);
      if (a.until === null) delete p.docs[a.doc];
      else p.docs[a.doc] = a.until;
      delete w.ops.nag[`doc|${p.id}|${a.doc}`];
      return a.until === null ? `${p.name}: ${DOCS[a.doc].name} בוטל` : `${p.name}: ${DOCS[a.doc].name} בתוקף עד ${dm(a.until)}`;
    }
    case "svcadd": {
      const p = provOf(w, a.provider);
      const nb = w.nbs.find((n) => n.id === a.nb);
      if (!p || !nb || !tplBy(w, a.tpl) || (!nb.setup && !ready(w, p))) return "";
      w.services.push({ id: `${a.nb}-s${++w.seq}x`, tpl: a.tpl, nb: a.nb, days: a.days, hour: a.hour, walk: a.walk, place: a.place, provider: a.provider, opened: nb.setup ? nb.setup.opens : a.start, cancelP: 0.015, taken: 0, cap: a.cap, price: a.price, status: nb.setup ? "draft" : undefined, ...(T[a.tpl] ? {} : { own: { ...tplBy(w, a.tpl)! } }) });
      return `נוספה קבוצה: ${tplBy(w, a.tpl)!.name}, ${nb.name}${nb.setup ? "" : `. מתחילה ${dm(a.start)}`}`;
    }
    case "svcmove":
      return applyMove(w, a);
    case "svcset": {
      const s = w.services.find((x) => x.id === a.id);
      if (!s) return "";
      const t = `${tpl(s).name}, ${nm(s.nb)}`;
      if (a.cap !== undefined) {
        s.cap = Math.max(s.taken, a.cap);
        return `קיבולת ${t}: ${s.cap}`;
      }
      if (a.status === "open") {
        const p = provOf(w, s.provider);
        if (p && !ready(w, p)) return "";
        s.status = undefined;
        s.stopped = undefined;
        return `חודשה הפעילות: ${t}`;
      }
      if (a.status === "paused") {
        s.status = "paused";
        s.stopped = w.day;
        return `הוקפאה הפעילות: ${t}. הנקודות השמורות חזרו`;
      }
      let k = 0;
      for (const p of w.people) for (const e of p.enr) if (e.svc === s.id && (e.status === "active" || e.status === "wait" || e.status === "proposed")) {
        if (e.status === "active") { p.lost = { tpl: s.tpl, day: w.day }; k++; }
        if (e.status !== "active") e.never = true;
        e.status = "ended"; e.end = w.day; e.why = "השירות נסגר";
      }
      s.taken = 0;
      s.status = "closed";
      s.stopped = w.day;
      return `נסגר השירות: ${t}. ${k} אנשים עברו למלוות שלהם כדי לקבל חלופה`;
    }
    case "nag":
      w.ops.nag[a.key] = w.day;
      return a.did ? `${a.did === "check" ? "סומן לבדיקה מה לא עובד אצל" : a.did === "talk" ? "סומן לתיאום שיחת בירור עם" : "סומן להציע קבוצה נוספת של"} ${a.who}. ${a.text}` : `תזכורת ל${a.who}: ${a.text}`;
    case "pay": {
      const r = payments(w, a.month).find((x) => x.prov === a.prov);
      // יומן ישן: הסכום כולל הכול, כמו שחושב אז
      if (!r || (r.paid && r.paid.st !== "failed") || r.gaps || monthEnd(a.month) > w.day || r.noDocs) return "";
      w.ops.pay[`${a.month}|${a.prov}`] = { sum: r.sum + r.excluded, day: w.day, by: "ניהול" };
      return `אושר תשלום ${monthName(a.month)}: ${a.prov}, ${num(r.sum)} ₪`;
    }
    case "nbadd": {
      const id = `n${++w.seq}`;
      const nb: Neighborhood = { id, name: a.name, auth: a.auth ?? w.nbs.find((n) => n.id === a.copy)?.auth, n: a.n, lang: a.lang, setup: { opens: a.opens, from: w.day, checks: {} } };
      w.nbs.push(nb);
      if (a.copy) for (const s of w.services.filter((x) => x.nb === a.copy && x.status !== "closed")) w.services.push({ ...s, id: `${id}-s${++w.seq}x`, nb: id, opened: a.opens, taken: 0, cancelP: 0.015, status: "draft" });
      return `נפתחה הקמה: ${a.name}, ${num(a.n)} זכאים, פתיחה ב-${dm(a.opens)}`;
    }
    case "nbcheck": {
      const nb = w.nbs.find((n) => n.id === a.nb);
      if (!nb?.setup) return "";
      if (a.on) nb.setup.checks[a.k] = w.day;
      else delete nb.setup.checks[a.k];
      return `${nb.name}: ${gates(w, nb).find((g) => g.k === a.k)?.name ?? a.k} ${a.on ? "אושר" : "נפתח מחדש"}`;
    }
    case "nbopen": {
      const nb = w.nbs.find((n) => n.id === a.nb);
      if (!nb?.setup || gates(w, nb).some((g) => !g.done)) return "";
      nb.setup = undefined;
      for (const s of w.services) if (s.nb === nb.id && s.status === "draft") { s.status = undefined; s.opened = w.day; }
      for (const p of w.people) if (p.nb === nb.id) { p.joined = w.day; p.assigned = w.day; p.lastContact = w.day; }
      return `${nb.name} נפתחה. ${num(w.people.filter((p) => p.nb === nb.id).length)} אנשים מחכים לשיחת היכרות`;
    }
  }
  return null;
}

export { workdays, DOW, wd, byNb, supply, svcOf, TPL, COST, live };
