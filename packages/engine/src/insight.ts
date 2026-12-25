// מה שהמלווה צריכה לדעת: מי אדם, מה קורה אצלו, ומה כדאי לעשות. הכול לפי כללים גלויים, ושום דבר לא נרשם לבד.
import { stageOf, suggestStage } from "./care";
import { active, came, compNow, hits, isOff, open, svcOf, tpl, trailing, util30 } from "./core";
import { ASK, BARRIERS } from "./data";
import { helpers, options, type Option } from "./fixes";
import { kept, recommend } from "./match";
import { flag, today, type Item } from "./triage";
import type { AttKind, BarrierId, Enrollment, Fix, GoalId, Person, World } from "./types";
import { pct } from "./util";

const he = (p: Person, m: string, f: string) => (p.g === "m" ? m : f);
/** מפגשים שנרשם בהם אם הגיעו או לא, מהישן לחדש */
const counted = (e: Enrollment) => e.att.filter((a) => a[1] === "came" || a[1] === "missed");
const shortOf = (w: World, e: Enrollment) => tpl(svcOf(w, e.svc)).short;
const real = (w: World, p: Person) => active(p).filter((e) => tpl(svcOf(w, e.svc)).kind !== "product");

export interface Profile {
  motives: { g: GoalId }[];
  /** כוח מוצג רק עם העובדה שמוכיחה אותו */
  strengths: { name: string; fact: string }[];
  challenges: { b: BarrierId; text: string; days: number }[];
  convenient: string[];
}
export function profile(w: World, p: Person): Profile {
  const strengths: Profile["strengths"] = [];
  const add = (name: string, fact: string) => strengths.push({ name, fact });
  const steady = p.enr
    .filter((e) => e.status === "active")
    .map((e) => ({ e, last: counted(e).slice(-6) }))
    .filter((x) => x.last.length >= 4)
    .map((x) => ({ ...x, came: x.last.filter((a) => a[1] === "came").length }))
    .filter((x) => x.came / x.last.length >= 0.75)
    .sort((a, b) => b.came / b.last.length - a.came / a.last.length)[0];
  if (steady) add("התמדה", `${he(p, "הגיע", "הגיעה")} ${steady.came} מתוך ${steady.last.length} הפעמים האחרונות ל${shortOf(w, steady.e)}`);
  const gave = p.enr.filter((e) => svcOf(w, e.svc).tpl === "give").reduce((a, e) => a + e.att.filter((x) => x[1] === "came").length, 0);
  if (gave) add("התנדבות", `${he(p, "התנדב", "התנדבה")} ${gave === 1 ? "פעם אחת" : `${gave} פעמים`} באריזת מזון`);
  const own = p.enr.find((e) => e.sel?.by === "self" && e.status !== "wait");
  if (own) add("בחירה עצמאית", `${he(p, "בחר בעצמו", "בחרה בעצמה")} ב${shortOf(w, own)}`);
  const solved = p.barriers.find((b) => b.solved !== undefined);
  if (solved) add("התגברות על קושי", `הקושי "${BARRIERS[solved.id].about}" נפתר`);
  const m = p.meas.at(-1);
  if (m && m.a[3] === 3) add("תפקוד עצמאי", `במדידה האחרונה: להתלבש, להתקלח ולקום ${he(p, "לא קשה לו", "לא קשה לה")}`);
  const pm = p.prefs?.when;
  return {
    motives: p.goals.map((g) => ({ g })),
    strengths,
    challenges: p.barriers.filter((b) => b.solved === undefined).map((b) => ({ b: b.id, text: BARRIERS[b.id].about, days: w.day - b.since })),
    convenient: [pm === "am" || (!pm && p.morning) ? "בבוקר" : pm === "pm" ? "אחר הצהריים" : "", p.channel === "app" ? "באפליקציה" : "בטלפון", p.prefs?.small ? "קבוצה קטנה" : ""].filter(Boolean),
  };
}

export interface FocusRow {
  p: Person;
  line: string;
  late?: boolean;
  item?: Item;
}
export interface Focus {
  today: FocusRow[];
  slip: FocusRow[];
  ready: FocusRow[];
  wins: FocusRow[];
}
/** ירידה של 40% ומעלה, ארבעה שבועות מול ארבעה. מתחת לשלוש הגעות אין ממה לרדת */
export const DROP = 0.6;
export const MIN_BEFORE = 3;
/** כמה מדדים עלו וכמה ירדו, מהכניסה עד היום */
function moved(p: Person) {
  const a = p.meas[0], b = p.meas.length > 1 ? p.meas.at(-1) : undefined;
  if (!a || !b) return null;
  const up = ASK.filter((_, i) => b.a[i]! > a.a[i]!);
  return { up, down: ASK.filter((_, i) => b.a[i]! < a.a[i]!).length };
}
/** מי מהאנשים של המלווה נמצא בכל מיקוד */
export function focus(w: World, comp: string): Focus {
  const ps = w.people.filter((p) => compNow(w, p) === comp && p.joined <= w.day);
  const out: Focus = { today: today(w, comp).first.map((i) => ({ p: i.p, line: i.title, late: i.due < w.day, item: i })), slip: [], ready: [], wins: [] };
  for (const p of ps) {
    if (p.hospital === undefined && p.track?.k !== "pause" && !flag(w, p)) {
      const before = came(p, w.day - 56, w.day - 28), now = came(p, w.day - 28, w.day);
      if (before >= MIN_BEFORE && now <= before * DROP) out.slip.push({ p, line: `${now} הגעות בארבעה שבועות, לעומת ${before} בארבעה שלפניהם` });
    }
    const s = stageOf(p);
    if (s && s.n < 4 && suggestStage(w, p).n > s.n) out.ready.push({ p, line: `משלב ${s.n} לשלב ${s.n + 1}` });
    const m = moved(p);
    if (m && m.up.length > m.down) out.wins.push({ p, line: `השתפר: ${m.up.slice(0, 2).map((q) => q.name).join(", ")}` });
  }
  return out;
}

export interface FileStats {
  n: number;
  active: number;
  util: number;
  target: number;
  better: number;
  two: number;
  ready: number;
}
/** ארבעת המדדים של התיק, מול היעד */
export function fileStats(w: World, comp: string): FileStats {
  const ps = w.people.filter((p) => compNow(w, p) === comp && p.joined <= w.day);
  // ניצול נמדד למי שבתוכנית חודש ומעלה, כמו בתמונת השכונה
  const old = ps.filter((p) => p.joined <= w.day - 30);
  const two = ps.filter((p) => p.meas.length > 1);
  return {
    n: ps.length,
    active: ps.filter((p) => came(p, w.day - 30, w.day) >= 2).length,
    util: old.length ? old.reduce((a, p) => a + util30(w, p), 0) / old.length : 0,
    target: w.rules.target,
    better: two.filter((p) => { const m = moved(p)!; return m.up.length > m.down; }).length,
    two: two.length,
    ready: focus(w, comp).ready.length,
  };
}

export type ServiceState = "works" | "part" | "stuck";
export interface Lately {
  services: { e: Enrollment; state: ServiceState; last: AttKind[]; hits: BarrierId[] }[];
  /** הגעות בכל אחד מ-12 השבועות האחרונים, מהישן לחדש */
  weeks: number[];
}
const stateOf = (e: Enrollment): ServiceState => {
  if (trailing(e) >= 2) return "stuck";
  const x = counted(e).slice(-3);
  return x.length >= 3 && x.every((a) => a[1] === "came") ? "works" : "part";
};
/** מה קורה עכשיו: כל פעילות, ההגעות האחרונות בה, ואם היא עובדת */
export function lately(w: World, p: Person): Lately {
  return {
    services: real(w, p).map((e) => ({ e, state: stateOf(e), last: e.att.slice(-6).map((a) => a[1]), hits: hits(p, svcOf(w, e.svc), e) })),
    weeks: Array.from({ length: 12 }, (_, i) => came(p, w.day - 7 * (12 - i) + 1, w.day - 7 * (11 - i) + 1)),
  };
}

/** שש המדידות: בכניסה מול האחרונה */
export function shift(p: Person): { id: string; name: string; from: number; to: number; dir: "up" | "same" | "down" | null }[] {
  const a = p.meas[0];
  if (!a) return [];
  const b = p.meas.length > 1 ? p.meas.at(-1)! : a;
  return ASK.map((q, i) => ({ id: q.id, name: q.name, from: a.a[i]!, to: b.a[i]!, dir: p.meas.length < 2 ? null : b.a[i]! > a.a[i]! ? "up" : b.a[i]! < a.a[i]! ? "down" : "same" }));
}

export type AgentName = "מיפוי" | "עדכון" | "התאמה" | "מוטיבציה" | "מדידה";
export interface Idea {
  id: string;
  what: string;
  why: string;
  /** לפי מה */
  basis: string;
  agent: AgentName;
  /** הקושי שההצעה עונה עליו */
  b?: BarrierId;
  /** הפעולה, כמו שהיא בתיעוד השיחה */
  option: Option;
  fix: Fix;
}
const FEW = "עוד אין מספיק ניסיון";
export const WEAK = 0.4;
/** על מה אפשר לסמוך: כמה מאלה עם אותו קושי התמידו. פחות מעשרה אנשים אינם ניסיון */
function proof(w: World, key: string, b?: BarrierId): string {
  const k = b ? kept(w, key, b) : kept(w, key);
  return k.n >= 10 ? `${pct(k.kept / k.n)} התמידו שמונה שבועות${b ? ", מבין אנשים עם אותו קושי" : ""} (${k.n})` : FEW;
}

/** עד שלוש הצעות: תמיכה בקושי, החלפה או תוספת, ולהישען על מה שעובד */
export function ideas(w: World, p: Person, item?: Item | null): Idea[] {
  if (!p.goals.length || p.hospital !== undefined) return [];
  const mine = real(w, p);
  const stuck = mine.find((e) => e.id === item?.eid) ?? mine.find((e) => trailing(e, p.handled) >= 2) ?? mine.find((e) => stateOf(e) === "stuck");
  const b = open(p).find((x) => !stuck || hits(p, svcOf(w, stuck.svc), stuck).includes(x)) ?? open(p)[0];
  const said = b ? `${he(p, "כי סיפר", "כי סיפרה")}: "${BARRIERS[b].self}"` : "";
  const missed = stuck ? `${trailing(stuck)} מפגשים ברצף בלי הגעה ל${shortOf(w, stuck)}` : "";
  const out: Idea[] = [];
  const push = (option: Option, x: Omit<Idea, "id" | "option" | "fix">) => {
    if (isOff(w, x.agent === "מוטיבציה" ? "motivate" : "match")) return;
    if (out.length < 3 && !out.some((o) => o.option.id === option.id || (option.s && o.option.s?.id === option.s.id && o.option.fix.k === option.fix.k))) out.push({ id: option.id, option, fix: option.fix, ...x });
  };
  // תמיכה בקושי: להגיע למה שכבר בסל
  if (stuck && b) {
    const help = helpers(w, p, svcOf(w, stuck.svc), [b]).find((h) => h.b === b);
    if (help) push(help, { what: help.title, why: said, basis: missed || help.sub, agent: "מוטיבציה", b });
  }
  // החלפה או תוספת, לפי מה שמחזיק אצל אחרים עם אותו קושי
  // מה שאצל רוב האנשים עם אותו קושי לא החזיק, לא מוצע
  const rank = (o: Option) => { const k = b ? kept(w, tpl(o.s!).key, b) : kept(w, tpl(o.s!).key); return k.n >= 10 ? k.kept / k.n : null; };
  const change = options(w, p, stuck, b ? [b] : []).filter((o) => o.main && o.s && (rank(o) ?? 1) >= WEAK).sort((x, y) => (rank(y) ?? WEAK) - (rank(x) ?? WEAK));
  for (const o of change.slice(0, 1))
    push(o, { what: o.title, why: said || missed || "מתאים למה שחשוב " + he(p, "לו", "לה"), basis: proof(w, tpl(o.s!).key, b), agent: "התאמה", ...(b ? { b } : {}) });
  // להישען על מה שעובד: תזכורת או חברה לפעילות שכבר מגיעים אליה, או עוד משהו באותו תחום
  const good = mine.find((e) => e.id !== stuck?.id && stateOf(e) === "works");
  const best = recommend(w, p, 3).filter((m) => !m.block);
  if (good) {
    const x = counted(good).slice(-6);
    const basis = `ל${shortOf(w, good)} ${he(p, "הגיע", "הגיעה")} ${x.filter((a) => a[1] === "came").length} מתוך ${x.length} הפעמים האחרונות`;
    const s = svcOf(w, good.svc);
    const near = best.find((m) => tpl(m.s).cat === tpl(s).cat && tpl(m.s).kind !== "product");
    if (near) push({ id: `s${near.s.id}`, main: true, s: near.s, fix: { k: "add", svc: near.s.id }, title: `להוסיף ${tpl(near.s).name}`, sub: near.why }, { what: `לבנות על מה שעובד: להוסיף ${tpl(near.s).short}`, why: `כאן עובד: ${tpl(s).short}`, basis, agent: "מוטיבציה" });
  }
  // בלי קושי ובלי משהו תקוע: ההתאמה הבאה
  for (const m of best) {
    if (out.length >= (stuck || b ? 2 : 3)) break;
    const g = p.goals.find((x) => tpl(m.s).goals.includes(x));
    push({ id: `s${m.s.id}`, main: true, s: m.s, fix: { k: "add", svc: m.s.id }, title: `להוסיף ${tpl(m.s).name}`, sub: m.why }, { what: `להוסיף ${tpl(m.s).name}`, why: m.why, basis: g ? proof(w, tpl(m.s).key) : FEW, agent: "התאמה" });
  }
  return out;
}
