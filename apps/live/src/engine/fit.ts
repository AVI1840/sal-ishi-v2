// מה שקורה סביב ההתאמה: חלופה כשמשהו לא מתאים, איך היה, בחירה של המלווה בניגוד להמלצה, אירועים, והאם ההתאמה הוגנת.
import { BODY, CAT_IDS, FLOOR, SMALL } from "./data";
import { check, live, runs, say, slot, svcOf, tpl } from "./core";
import { match, ranked, type Match } from "./match";
import { agg } from "./agg";
import { byNb, supply } from "./metrics";
import { cosy } from "./prefs";
import type { Action, Case, CaseEnd, CaseId, Enrollment, NopeId, OverId, Person, Role, Service, World } from "./types";
import { dm, rel } from "./util";

/** למה לא. אותן חמש סיבות בדחיית הצעה, בעזיבה ואחרי מפגש */
export const NOPE: Record<NopeId, { self: string; about: string }> = {
  time: { self: "השעה לא נוחה לי", about: "השעה לא נוחה" },
  far: { self: "רחוק לי", about: "רחוק" },
  hard: { self: "קשה לי מדי", about: "קשה מדי" },
  people: { self: "קשה לי להשתלב שם", about: "קשה להשתלב בקבוצה" },
  dull: { self: "זה לא מעניין אותי", about: "לא מעניין" },
};
export const NOPES = Object.keys(NOPE) as NopeId[];
/** המלווה בוחרת שירות שלא הומלץ. סיבה אחת, חובה */
export const OVER: Record<OverId, string> = { asked: "האדם ביקש את זה", knows: "היכרות עם האדם", again: "כבר עבד בעבר", try: "ניסיון קצר" };
export const OVERS = Object.keys(OVER) as OverId[];
export const CASE: Record<CaseId, { name: string; urgent: boolean }> = {
  complaint: { name: "משהו לא היה בסדר בשירות", urgent: false },
  fall: { name: "נפילה או פציעה במפגש", urgent: true },
  harm: { name: "חשש לפגיעה באדם", urgent: true },
  missing: { name: "לא מצליחים לאתר את האדם", urgent: true },
};
export const CASE_IDS = Object.keys(CASE) as CaseId[];
export const CLOSED: Record<CaseEnd, string> = { prov: "טופל מול המפעיל", moved: "האדם עבר לשירות אחר", care: "הועבר לגורם המטפל", up: "הועלה לרמה הארצית" };
export const CLOSES = Object.keys(CLOSED) as CaseEnd[];

/** שעה ומרחק הם של הקבוצה הזאת. כל סיבה אחרת היא של סוג השירות */
export function refuse(p: Person, s: Service, why?: NopeId) {
  p.dismissed[why === "time" || why === "far" ? s.id : s.tpl] = `${say(p, "אמר לא", "אמרה לא")}${why ? `: ${NOPE[why].about}` : ""}`;
}

/** עד שתי חלופות שעונות על הסיבה, ואפשר להירשם אליהן עכשיו */
export function alternatives(w: World, p: Person, svc: string, why: NopeId, eid?: string): Match[] {
  const s = svcOf(w, svc);
  const t = tpl(s);
  const have = new Set(p.enr.filter((e) => e.status !== "ended" && e.id !== eid).map((e) => svcOf(w, e.svc).tpl));
  const same = (x: Service) => tpl(x).goals.some((g) => t.goals.includes(g));
  const ok = (x: Service): boolean => {
    const y = tpl(x);
    switch (why) {
      case "time": return !!x.hour && slot(x) < 13 !== slot(s) < 13 && same(x);
      case "far": return (x.walk < s.walk || !x.walk) && same(x);
      case "hard": return y.key !== t.key && (y.helps.includes("fall") || !BODY.has(y.key)) && !y.hard.includes("fall") && same(x);
      case "people": return y.key !== t.key && cosy(x) && !y.hard.includes("shy") && same(x);
      case "dull": return y.key !== t.key && y.goals.some((g) => p.goals.includes(g)) && y.goals[0] !== t.goals[0];
    }
  };
  const out: Match[] = [];
  const xs = w.services
    .filter((x) => x.nb === p.nb && x.id !== s.id && runs(w, x) && tpl(x).kind !== "product" && tpl(x).cat !== "qol" && !have.has(x.tpl) && !p.dismissed[x.tpl] && !p.dismissed[x.id] && ok(x) && !check(w, p, x, eid))
    .map((x) => match(w, p, x))
    // קודם אותו שירות בזמן אחר, אחר כך לפי ההתאמה
    .sort((a, b) => Number(b.s.tpl === s.tpl) - Number(a.s.tpl === s.tpl) || a.watch.length - b.watch.length || b.score - a.score);
  for (const m of xs) if (!out.some((o) => o.s.tpl === m.s.tpl) && out.length < 2) out.push(m);
  return out;
}
/** מה אפשר להוציא מהסל כדי שהשירות הזה ייכנס. ריק: יש לו מקום גם בלי זה, או שגם החלפה לא תעזור */
export const swaps = (w: World, p: Person, s: Service): Enrollment[] => {
  const b = check(w, p, s)?.code;
  return b === "points" || b === "month" || b === "clash" ? p.enr.filter((e) => e.status === "active" && tpl(svcOf(w, e.svc)).kind !== "product" && !check(w, p, s, e.id)) : [];
};
/** המפגש האחרון שאפשר לשאול עליו: אתמול או שלשום, ועוד לא נענה */
export function toAsk(w: World, p: Person): { e: Enrollment; day: number } | null {
  let out: { e: Enrollment; day: number } | null = null;
  for (const e of p.enr) {
    if (e.status !== "active" || tpl(svcOf(w, e.svc)).kind === "product") continue;
    const a = e.att.filter((x) => x[1] === "came").at(-1);
    if (!a || a[0] < w.day - 2 || e.fb?.some((f) => f[0] === a[0])) continue;
    // שואלים אחרי הפעם הראשונה, ואחר כך פעם בשלושה שבועות. לא אחרי כל מפגש
    const last = e.fb?.at(-1)?.[0];
    if (last !== undefined && w.day - last < 21) continue;
    if (!out || a[0] > out.day) out = { e, day: a[0] };
  }
  return out;
}
/** כל השירותים בשכונה שהמלווה יכולה לבחור מעבר להמלצות, עם מה שמונע */
export const others = (w: World, p: Person, not: string[]) => ranked(w, p).filter((m) => !not.includes(m.s.id));

export const cases = (w: World, nb?: string): Case[] => (w.ops.cases ?? []).filter((c) => c.done === undefined && (!nb || c.nb === nb)).sort((a, b) => Number(CASE[b.k].urgent) - Number(CASE[a.k].urgent) || a.day - b.day);
export const orders = (w: World, ok: (s: Service) => boolean) => w.people.flatMap((p) => p.enr.filter((e) => e.status === "active" && e.order !== undefined && ok(svcOf(w, e.svc))).map((e) => ({ p, e, s: svcOf(w, e.svc) }))).sort((a, b) => a.e.order! - b.e.order!);

interface Out { text: string; role: Role; p?: Person; who?: string }
interface Do { add: (p: Person, s: Service, by: Role, over?: OverId) => Enrollment; end: (e: Enrollment, why: string) => void; deliver: (p: Person, e: Enrollment) => void }
export function applyFit(w: World, a: Extract<Action, { t: "swap" | "prefs" | "felt" | "book" | "case" | "caseset" | "deliver" | "svcoff" }>, f: Do): Out {
  const no: Out = { text: "", role: "companion" };
  const p = "pid" in a && a.pid ? w.people.find((x) => x.id === a.pid) : undefined;
  switch (a.t) {
    case "swap": {
      const e = p?.enr.find((x) => x.id === a.eid && x.status === "active");
      const s = svcOf(w, a.svc);
      if (!p || !e || check(w, p, s, e.id)) return no;
      const old = tpl(svcOf(w, e.svc));
      f.end(e, a.why ? `הוחלף: ${NOPE[a.why].about}` : "הוחלף");
      f.add(p, s, a.role, a.over);
      return { p, role: a.role, text: `${old.name} הוחלף ב${tpl(s).name}${a.why ? `. ${NOPE[a.why].about}` : ""}${a.over ? `. בחירה של המלווה: ${OVER[a.over]}` : ""}` };
    }
    case "prefs": {
      if (!p) return no;
      p.prefs = a.prefs;
      if (a.prefs.when) p.morning = a.prefs.when === "am";
      const t = [a.prefs.when && (a.prefs.when === "am" ? "בבוקר" : "אחר הצהריים"), a.prefs.small && "קבוצה קטנה"].filter(Boolean);
      return { p, role: a.role, text: `עדכון העדפות: ${t.length ? t.join(", ") : "אין העדפה"}` };
    }
    case "felt": {
      const e = p?.enr.find((x) => x.id === a.eid);
      if (!p || !e || !e.att.some((x) => x[0] === a.day && x[1] === "came")) return no;
      e.fb = [...(e.fb ?? []).filter((x) => x[0] !== a.day), [a.day, a.v]];
      const s = svcOf(w, e.svc);
      // לא היה טוב: המלווה מתקשרת, גם אם האדם לא ביקש
      if (a.v === 0 && !a.bad && p.callback === undefined && a.why) p.callback = w.day;
      if (a.bad) {
        (w.ops.cases ??= []).push({ id: `k${++w.seq}`, nb: p.nb, k: "complaint", day: w.day, by: "citizen", pid: p.id, svc: s.id });
        p.callback = w.day;
      }
      return { p, role: "citizen", text: `אחרי ${tpl(s).short}: ${a.v === 2 ? "היה טוב" : a.v === 1 ? "היה בסדר" : "לא היה טוב"}${a.why ? `: ${NOPE[a.why].about}` : ""}${a.bad ? ". משהו לא היה בסדר, הועבר לרכז ולמלווה" : ""}` };
    }
    case "book": {
      if (!p || a.day < w.day) return no;
      p.visit = { day: a.day, k: a.k };
      p.snooze = a.day;
      return { p, role: "companion", text: `נקבע${a.k === "visit" ? " ביקור בית" : "ה שיחה"} ל${rel(a.day, w.day) === dm(a.day) ? `-${dm(a.day)}` : rel(a.day, w.day)}` };
    }
    case "case": {
      if (!w.nbs.some((n) => n.id === a.nb)) return no;
      (w.ops.cases ??= []).push({ id: `k${++w.seq}`, nb: a.nb, k: a.k, day: w.day, by: a.role, ...(a.pid ? { pid: a.pid } : {}), ...(a.svc ? { svc: a.svc } : {}) });
      const s = a.svc ? svcOf(w, a.svc) : undefined;
      return { p, role: a.role, ...(a.role === "provider" && s ? { who: s.provider } : {}), text: `דווח לרכז: ${CASE[a.k].name}${s ? `, ${tpl(s).short}` : ""}` };
    }
    case "caseset": {
      const c = w.ops.cases?.find((x) => x.id === a.id && x.done === undefined);
      if (!c) return no;
      c.done = w.day;
      c.res = a.res;
      return { p: w.people.find((x) => x.id === c.pid), role: "ops", text: `נסגר: ${CASE[c.k].name}. ${CLOSED[a.res]}` };
    }
    case "deliver": {
      const e = p?.enr.find((x) => x.id === a.eid && x.status === "active" && x.order !== undefined);
      if (!p || !e) return no;
      const s = svcOf(w, e.svc);
      f.deliver(p, e);
      return { p, role: a.role, ...(a.role === "provider" ? { who: s.provider } : {}), text: `${tpl(s).name} סופק. הנקודות ירדו עכשיו.` };
    }
    case "svcoff": {
      const s = svcOf(w, a.svc);
      if (!s || a.day < w.day || s.off?.includes(a.day)) return no;
      s.off = [...(s.off ?? []), a.day];
      let n = 0;
      for (const q of w.people) for (const e of q.enr) if (e.svc === s.id && e.status === "active" && e.start <= a.day && !e.att.some((x) => x[0] === a.day)) {
        e.att.push([a.day, "provider"]);
        e.att.sort((x, y) => x[0] - y[0]);
        n++;
      }
      return { role: a.role, who: s.provider, text: `המפעיל ביטל את ${tpl(s).name}, ${dm(a.day)}. ${n} אנשים קיבלו הודעה, והנקודות נשארו אצלם.` };
    }
  }
}

export interface FairRow {
  dim: string;
  name: string;
  n: number;
  /** קיבלו שירות ראשון תוך 21 יום מההצטרפות */
  fast: number | null;
  /** המשיכו להגיע אחרי שמונה שבועות */
  kept: number | null;
  /** יש להם עכשיו לפחות שתי הצעות פנויות */
  open: number | null;
  /** פער של יותר מ-10 נקודות אחוז מכל השאר, לרעה */
  gap: string[];
}
/** האם ההתאמה עובדת באותה מידה לכל קבוצה. קבוצה קטנה לא מוצגת */
export const fair = agg("fair", (w: World): FairRow[] => {
  const on = new Set(live(w).map((n) => n.id));
  const xs = w.people.filter((p) => on.has(p.nb) && p.goals.length && p.joined <= w.day - 30).map((p) => {
    let first = Infinity, k = 0, n = 0;
    for (const e of p.enr) {
      const c = e.att.find((a) => a[1] === "came");
      if (c) first = Math.min(first, c[0] - p.joined);
      if (e.start <= w.day - 56 && e.att.length && tpl(svcOf(w, e.svc)).kind !== "product") { n++; if (e.att.some((a) => a[1] === "came" && a[0] >= e.start + 49 && a[0] <= e.start + 77)) k++; }
    }
    return { p, fast: first <= 21, k, n, open: ranked(w, p, true).filter((m) => !m.block).length + p.enr.filter((e) => e.status === "active").length >= 2 };
  });
  type X = (typeof xs)[number];
  const dims: [string, string, (p: Person) => boolean][] = [
    ...([1, 2, 3] as const).map((l): [string, string, (p: Person) => boolean] => ["רמת סיעוד", `רמה ${l}`, (p) => p.level === l]),
    ["מגדר", "נשים", (p) => p.g === "f"], ["מגדר", "גברים", (p) => p.g === "m"],
    ["גיל", "עד 79", (p) => p.age < 80], ["גיל", "80 ומעלה", (p) => p.age >= 80],
    ...["עברית", "ערבית", "רוסית"].map((l): [string, string, (p: Person) => boolean] => ["שפה", l, (p) => p.lang === l]),
    ["ניידות", "הולכים לבד", (p) => p.mobility === "walk"], ["ניידות", "הליכון", (p) => p.mobility === "walker"], ["ניידות", "לא יוצאים מהבית", (p) => p.mobility === "home"],
  ];
  const calc = (ys: X[]) => { const n = ys.reduce((a, y) => a + y.n, 0); return { fast: ys.length >= SMALL ? ys.filter((y) => y.fast).length / ys.length : null, kept: n >= SMALL ? ys.reduce((a, y) => a + y.k, 0) / n : null, open: ys.length >= SMALL ? ys.filter((y) => y.open).length / ys.length : null }; };
  return dims.flatMap(([dim, name, f]) => {
    const a = xs.filter((x) => f(x.p));
    if (!a.length) return [];
    const m = calc(a), r = calc(xs.filter((x) => !f(x.p)));
    const low = (k: "fast" | "kept" | "open") => a.length >= 30 && m[k] !== null && r[k] !== null && r[k]! - m[k]! > 0.1;
    return [{ dim, name, n: a.length, ...m, gap: (["fast", "kept", "open"] as const).filter(low) }];
  });
});

export interface OverRow { k: OverId; n: number; came: number }
/** מה קורה כשהמלווה בוחרת אחרת מההמלצה */
export const overs = agg("overs", (w: World): OverRow[] => OVERS.map((k) => {
  let n = 0, c = 0;
  for (const p of w.people) for (const e of p.enr) if (e.sel?.over === k) { n++; if (e.att.some((x) => x[1] === "came")) c++; }
  return { k, n, came: c };
}));

export interface Cond { k: string; name: string; now: string; need: string; ok: boolean | null }
export interface Ready { nb: string; name: string; n: number; util: number; first: number; late: number; seats: number; cs: Cond[]; go: boolean }
/** תנאי המעבר לשכונה הבאה, לכל שכונה שכבר עובדת. מה שאין לו סף שהוכרע לא נצבע ולא חוסם */
export const ready = agg("ready", (w: World): Ready[] => {
  const nb = byNb(w), sup = supply(w);
  return live(w).map((n) => {
    const b = nb.find((x) => x.id === n.id)!;
    const ps = w.people.filter((p) => p.nb === n.id && p.joined <= w.day - 14 && p.goals.length);
    const t0 = ps.length ? ps.filter((p) => p.meas.length).length / ps.length : 0;
    const s = sup.filter((x) => x.nb === n.id);
    const cats = s.filter((x) => x.ok).length;
    const bad = (w.ops.cases ?? []).filter((c) => c.nb === n.id && c.done === undefined && CASE[c.k].urgent).length;
    const two = ps.filter((p) => p.meas.length > 1);
    const out = two.length >= SMALL ? two.filter((p) => p.meas.at(-1)!.a[0]! > p.meas[0]!.a[0]!).length / two.length : null;
    const pc = (x: number) => `${Math.floor(x * 100 + 1e-9)}%`;
    const cs: Cond[] = [
      { k: "t0", name: "נמדדו בכניסה", now: pc(t0), need: "95%", ok: t0 >= 0.95 },
      { k: "util", name: "ניצול הסל", now: pc(b.util), need: pc(w.rules.target), ok: b.util >= w.rules.target },
      { k: "supply", name: "היצע", now: `${cats} מ-${CAT_IDS.length} תחומים`, need: `${FLOOR} שירותים בתחום`, ok: cats === CAT_IDS.length },
      { k: "load", name: "אנשים למלווה", now: String(b.load), need: `עד ${w.rules.caseload}`, ok: b.load <= w.rules.caseload },
      { k: "safe", name: "אירועי בטיחות פתוחים", now: String(bad), need: "0", ok: !bad },
      { k: "out", name: "יוצאים יותר מהבית", now: out === null ? "מעט נתונים" : pc(out), need: "הסף עוד לא נקבע", ok: null },
    ];
    return { nb: n.id, name: n.name, n: b.n, util: b.util, first: b.first, late: b.late, seats: s.filter((x) => x.cat !== "prevention_products").reduce((a, x) => a + Math.max(0, x.seats - x.taken), 0), cs, go: cs.every((c) => c.ok !== false) };
  });
});
