// כל פעולה נבדקת לפני שהיא נרשמת. קודם הצורה (סוג וטווח), ואחרי ההרשאה גם התוכן והמצב.
// כל סוג פעולה חייב שורה כאן: סוג בלי בדיקה לא עובר typecheck.
import { AGENT_IDS, BARRIER_IDS, DEFAULT_RULES, GOAL_IDS, T } from "./data";
import type { User } from "./access";
import { countBlock, happened, sameCount, session, guestBlock } from "./attendance";
import { handled } from "./billing";
import { moveBlock } from "./move";
import { payBlock, payments } from "./ops";
import { reportedBy, sampled, VERIFY, vKey } from "./verify";
import { dm, monthEnd, monthStart } from "./util";
import { check, recorded, sessions } from "./core";
import { CASE_IDS, CLOSES, NOPE, OVERS } from "./fit";
import { DOC_IDS, gates, provOf, ready } from "./ops";
import { canLight, CONTRIB, contribLeft, discLevel, EXITS, fund, mealBlock } from "./policy";
import { arr, BAD, bool, by, day, id, int, nullable, num, obj, oneOf, pair, str, type Sch } from "./shape";
import type { Action, Person, World } from "./types";

/** מספר טלפון בלי רווחים ומקפים. אם הוא תקין, נבדק בכלל */
const PHONE: Sch = (v) => (typeof v === "string" && v.length <= 30 ? v.replace(/[\s-]/g, "") : BAD);
const PHONE_OK = /^0\d{8,9}$/;
const BAD_PHONE = "טלפון לא תקין. 9 או 10 ספרות, שמתחילות ב-0";
const ROLE = oneOf(["citizen", "companion", "state", "provider", "ops"]);
const NOPES = oneOf(Object.keys(NOPE));
const OVER = oneOf(OVERS);
const GOALS = arr(oneOf(GOAL_IDS), GOAL_IDS.length);
const BARS = arr(oneOf(BARRIER_IDS), BARRIER_IDS.length);
const TEXT = str(500);
const PREFS = obj({}, { when: oneOf(["am", "pm"]), small: bool });
const ANSWERS = arr(int(0, 10), 20, 1);
const FIX = by("k", {
  buddy: obj({ k: str(10), svc: id, buddy: str(80, 1) }),
  escort: obj({ k: str(10), svc: id }),
  remind: obj({ k: str(10), svc: id }),
  swap: obj({ k: str(10), eid: id, svc: id }),
  add: obj({ k: str(10), svc: id }),
  refer: obj({ k: str(10), to: str(80, 1) }),
});
const ROW = obj({ ext: id, first: str(60), last: str(60), g: oneOf(["m", "f"]), age: int(0, 130), level: oneOf([1, 2, 3]), lang: str(30), phone: str(30), alone: bool, mobility: oneOf(["walk", "walker", "home"]) });
/** ערכי הכללים: אותם שדות כמו בברירת המחדל. ריק (null) מותר במה שעוד לא הוכרע */
const fields = (x: object): Record<string, Sch> => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === "halfTo" ? oneOf(["full", "light", null]) : like(v)]));
const like = (x: unknown): Sch => (x && typeof x === "object" ? obj({}, fields(x)) : typeof x === "boolean" ? bool : nullable(num(0, 1e6)));


const shape = (fields: Record<string, Sch>, optional: Record<string, Sch> = {}) => obj({ t: str(20), ...fields }, optional);

export const SHAPES: { [K in Action["t"]]: Sch } = {
  tick: shape({ days: int(1, 366) }),
  enroll: shape({ pid: id, svc: id, role: ROLE }, { rec: bool, over: OVER }),
  limit: shape({ pid: id, st: oneOf(["none", "ask", "ok", "no"]) }),
  leave: shape({ pid: id, eid: id, role: ROLE }, { why: NOPES }),
  cancel: shape({ pid: id, eid: id, day, role: ROLE }),
  answer: shape({ pid: id, eid: id, yes: bool }, { why: NOPES }),
  swap: shape({ pid: id, eid: id, svc: id, role: ROLE }, { why: NOPES, over: OVER }),
  prefs: shape({ pid: id, prefs: PREFS, role: ROLE }),
  felt: shape({ pid: id, eid: id, day, v: oneOf([0, 1, 2]) }, { bad: bool, why: NOPES }),
  book: shape({ pid: id, day, k: oneOf(["call", "visit"]) }),
  case: shape({ nb: id, k: oneOf(CASE_IDS), role: ROLE }, { pid: id, svc: id }),
  caseset: shape({ id, res: oneOf(CLOSES) }),
  deliver: shape({ pid: id, eid: id, role: ROLE }),
  svcoff: shape({ svc: id, day, role: ROLE }),
  callback: shape({ pid: id }),
  goals: shape({ pid: id, goals: GOALS, barriers: BARS, role: ROLE }, { call: bool }),
  family: shape({ pid: id, on: bool }),
  noanswer: shape({ pid: id }),
  talk: shape({ pid: id, note: TEXT, barriers: BARS, fixes: arr(FIX, 10), consent: oneOf(["app", "voice"]) }),
  dismiss: shape({ pid: id, tpl: id, why: TEXT }),
  asked: shape({ pid: id, tpl: id }),
  propose: shape({ pid: id, svc: id }, { over: OVER, eid: id }),
  measure: shape({ pid: id, a: ANSWERS }, { sat: int(0, 10) }),
  review: shape({ pid: id, res: oneOf(["adapt", "light", "pause"]), why: TEXT }),
  track: shape({ pid: id, k: oneOf(["full", "light"]) }, { why: TEXT }),
  stage: shape({ pid: id, n: oneOf([1, 2, 3, 4]) }, { lead: bool, note: TEXT }),
  spent: shape({ pid: id, k: oneOf(["call", "visit", "meet", "coord"]), min: num(1, 480) }),
  exit: shape({ pid: id, why: oneOf(Object.keys(EXITS)) }),
  disc: shape({ pid: id, pct: num(1, 100), why: TEXT }),
  appeal: shape({ pid: id, why: TEXT, role: ROLE }),
  meal: shape({ pid: id, why: TEXT }),
  contrib: shape({ pid: id, what: oneOf(Object.keys(CONTRIB)) }),
  suggest: shape({ nb: id, name: str(80, 1), tpl: id, note: TEXT }, { role: oneOf(["provider"]) }),
  welcome: shape({ pid: id, goals: GOALS, barriers: BARS, a: ANSWERS, channel: oneOf(["app", "phone"]) }, { avoid: bool, prefs: PREFS }),
  roll: shape({ svc: id, came: arr(id, 500) }, { day }),
  report: shape({ svc: id, day, n: int(0, 2000), came: arr(id, 500), guests: int(0, 500) }, { why: TEXT }),
  fix: shape({ svc: id, day, rev: int(0, 100000), n: int(0, 2000), came: arr(id, 500), guests: int(0, 500), why: TEXT }),
  fixask: shape({ svc: id, day, n: int(0, 2000), came: arr(id, 500), guests: int(0, 500), why: TEXT }),
  fixset: shape({ id, ok: bool, why: TEXT }),
  guest: shape({ svc: id, day, pid: id }),
  decide: shape({ key: str(200, 1), choice: str(80, 1) }),
  rules: shape({ rules: obj({}, { ...fields(DEFAULT_RULES), off: arr(oneOf(AGENT_IDS), AGENT_IDS.length) }), label: str(200) }),
  view: shape({ pid: id }),
  catalog: shape({ rows: arr(obj({ code: str(20, 1), name: str(60, 2), cat: oneOf(["belonging", "health_function", "resilience", "digital", "prevention_products", "qol"]), kind: oneOf(["group", "small", "single", "home", "remote", "product"]), price: num(1, 2000), cap: int(1, 500), body: bool, classes: bool }, { desc: str(200) }), 500) }),
  edit: shape({ pid: id }, { phone: PHONE, address: str(120), contact: obj({ name: str(60), rel: str(30), phone: PHONE }), lang: str(30, 1) }),
  import: shape({ nb: id, file: str(200), rows: arr(ROW, 5000), bad: int(0, 100000) }, { upd: arr(obj({ ext: id }, { level: int(1, 9), first: str(60, 1), last: str(60, 1), phone: PHONE, lang: str(30, 1), mobility: oneOf(["walk", "walker", "home"]), alone: bool }), 5000) }),
  reqset: shape({ id, ok: bool }),
  sugset: shape({ id, res: oneOf(["ok", "no", "committee"]), why: TEXT }),
  comm: shape({ nb: id, sum: num(1, 1e7), what: str(200, 1) }),
  compend: shape({ comp: id }),
  payref: shape({ month: day, prov: str(80, 1), ok: bool, ref: str(80, 1) }),
  assign: shape({ moves: arr(pair(id, id), 5000, 1) }),
  compadd: shape({ nb: id, name: str(60, 1) }),
  away: shape({ comp: id, until: day, cover: id }),
  back: shape({ comp: id }),
  prov: shape({ name: str(80, 1) }),
  provdoc: shape({ id, doc: oneOf(DOC_IDS), until: nullable(day) }),
  svcadd: shape({ nb: id, tpl: id, provider: str(80, 1), days: arr(int(0, 6), 7), hour: str(5), place: str(120), walk: int(0, 120), cap: int(1, 999), start: day }, { price: num(0, 2000) }),
  svcset: shape({ id }, { status: oneOf(["open", "paused", "closed"]), cap: int(1, 500) }),
  svcmove: shape({ id, from: day, hour: str(5), place: str(120, 1), provider: str(80, 1) }, { price: num(0, 2000) }),
  hospital: shape({ pid: id, on: bool }),
  nag: shape({ key: str(120, 1), who: str(80, 1), text: str(300, 1) }, { did: oneOf(["check", "talk", "grow"]) }),
  pay: shape({ month: day, prov: str(80, 1), sum: num(0, 1e9) }),
  nbadd: shape({ name: str(60, 1), n: int(1, 100000), opens: day, lang: str(30, 1) }, { copy: id, auth: str(60) }),
  nbcheck: shape({ nb: id, k: id, on: bool }),
  nbopen: shape({ nb: id }),
  verify: shape({ pid: id, eid: id, svc: id, day, came: bool }),
  verifyset: shape({ pid: id, eid: id, svc: id, day, res: oneOf(["stands", "removed"]), why: str(200, 1) }),
  approve: shape({ month: day, prov: str(80, 1), sum: num(0, 1e9) }),
  transfer: shape({ month: day, prov: str(80, 1), ok: bool, ref: str(80) }),
};


/** עותק נקי של הפעולה, או null אם הצורה לא תקינה */
export function clean(a: unknown): Action | null {
  const k = a && typeof a === "object" ? (a as { t?: unknown }).t : undefined;
  if (typeof k !== "string" || !Object.hasOwn(SHAPES, k)) return null;
  const x = SHAPES[k as Action["t"]](a);
  return x === BAD ? null : (x as Action);
}

type Of<K extends Action["t"]> = Extract<Action, { t: K }>;
/** null: אפשר להמשיך. אחרת: מה לא עבר ומה עושים */
type Rule<K extends Action["t"]> = (w: World, a: Of<K>, u: User) => string | null;

const GONE = "הנתון לא נמצא. לרענן ולנסות שוב";
const who = (w: World, pid: string) => w.people.find((p) => p.id === pid);
const svc = (w: World, sid: string) => w.services.find((s) => s.id === sid);
const enrol = (p: Person | undefined, eid: string) => p?.enr.find((e) => e.id === eid);
const comp = (w: World, cid: string) => w.comps.find((c) => c.id === cid);
const nbOf = (w: World, nid: string) => w.nbs.find((n) => n.id === nid);
const HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;
/** תוקף מסמך: עד חמש שנים קדימה */
const DOC_AHEAD = 5 * 366;

const fits = (w: World, pid: string, sid: string, ignore?: string, wait = false): string | null => {
  const p = who(w, pid), s = svc(w, sid);
  if (!p || !s) return GONE;
  const b = check(w, p, s, ignore);
  return b && !(wait && b.code === "full") ? b.text : null;
};

/** המפעיל מדווח לבד על היום ועל יומיים אחורה. אחרי זה מבקשים תיקון */
export const REPORT_DAYS = 2;
const WHY = "צריך לכתוב למה";
/** מפגש שאפשר לדווח עליו: היה בלוח, לא בוטל וכבר הגיע יומו */
const meeting = (w: World, sid: string, d: number): string | null => {
  const s = svc(w, sid);
  if (!s) return GONE;
  if (d > w.day) return "המפגש עוד לא התקיים";
  return happened(s, d) ? null : "אין מפגש של הקבוצה ביום הזה";
};

const RULES: { [K in Action["t"]]?: Rule<K> } = {
  verify: (w, a, u) => {
    const p = w.people.find((x) => x.id === a.pid);
    const e = p?.enr.find((x) => x.id === a.eid && x.svc === a.svc);
    if (!p || !e?.att.some(([d, k]) => d === a.day && k === "came") || a.day < w.day - VERIFY.late) return GONE;
    if (!sampled(w, a.svc, a.day, a.eid, p)) return "ההגעה הזאת לא נבחרה לאימות";
    if (w.ops.ver?.[vKey(a.svc, a.day, a.eid)]) return "כבר נענה";
    return reportedBy(w, a.svc, a.day, u.id) ? "מי שדיווח על המפגש לא מאמת אותו" : null;
  },
  verifyset: (w, a, u) => {
    const x = w.ops.ver?.[vKey(a.svc, a.day, a.eid)];
    if (!x || x.came || x.res) return "אין אי התאמה פתוחה על ההגעה הזאת";
    if (x.by === u.id) return "מי שפתח את אי ההתאמה לא מכריע בה. צריך משתמש נוסף";
    return a.why.trim() ? null : "צריך לכתוב מה נבדק";
  },
  approve: (w, a, u) => {
    if (a.month !== monthStart(a.month)) return GONE;
    const r = payments(w, a.month).find((x) => x.prov === a.prov);
    if (!r) return "אין חשבון למפעיל בחודש הזה";
    if (r.paid && r.paid.st !== "failed") return "התשלום כבר אושר";
    const no = payBlock(r, monthEnd(a.month) <= w.day);
    if (no) return no;
    if (handled(w, u.id, a.prov, a.month, r.adj)) return "מי שדיווח או תיקן מפגש בחשבון הזה לא יכול לאשר אותו";
    return a.sum === r.due ? null : "הסכום השתנה. לרענן ולבדוק שוב";
  },
  transfer: (w, a, u) => {
    const x = w.ops.pay[`${a.month}|${a.prov}`];
    if (!x) return "החשבון עוד לא אושר";
    if (x.st === "paid") return "כבר נרשם שהתשלום בוצע";
    if (x.st === "failed") return "ההעברה חזרה. קודם מאשרים שוב";
    if (x.by === u.id) return "מי שאישר לא רושם את ההעברה. צריך משתמש נוסף";
    return a.ref.trim() ? null : "צריך לכתוב אסמכתה, או סיבת ההחזרה";
  },
  report: (w, a, u) => {
    const no = meeting(w, a.svc, a.day);
    if (no) return no;
    if (u.role === "provider" && a.day < w.day - REPORT_DAYS) return "עברו יותר מיומיים. שולחים בקשת תיקון לרכזת";
    if (u.role !== "provider" && !a.why?.trim()) return "צריך לכתוב למה רושמים במקום המפעיל";
    if (session(w, a.svc, a.day)) return "המפגש כבר דווח. אפשר לתקן";
    return countBlock(w, svc(w, a.svc)!, a.day, a);
  },
  fix: (w, a, u) => {
    const no = meeting(w, a.svc, a.day);
    if (no) return no;
    const r = session(w, a.svc, a.day);
    if (!r) return "המפגש עוד לא דווח. קודם מדווחים";
    if (r.rev !== a.rev) return "מישהו עדכן בינתיים. לרענן ולבדוק שוב";
    if (u.role === "provider" && a.day !== w.day) return "אחרי יום המפגש שולחים בקשת תיקון לרכזת";
    if (!a.why.trim()) return WHY;
    return sameCount(r, a) ? "אין שינוי מול מה שכבר רשום" : countBlock(w, svc(w, a.svc)!, a.day, a, r.came);
  },
  fixask: (w, a) => {
    const no = meeting(w, a.svc, a.day);
    if (no) return no;
    if (w.ops.asks?.some((x) => x.svc === a.svc && x.day === a.day && x.st === "open")) return "כבר יש בקשה פתוחה על המפגש הזה";
    if (!a.why.trim()) return WHY;
    const r = session(w, a.svc, a.day);
    if (r && a.day === w.day) return "היום אפשר לתקן ישירות, בלי בקשה";
    if (r && sameCount(r, a)) return "אין שינוי מול מה שכבר רשום";
    return countBlock(w, svc(w, a.svc)!, a.day, a, r?.came);
  },
  fixset: (w, a) => {
    const x = w.ops.asks?.find((y) => y.id === a.id);
    if (!x || x.st !== "open") return "הבקשה כבר טופלה";
    if (!a.ok) return a.why.trim() ? null : "צריך לכתוב למה הבקשה נדחית";
    const r = session(w, x.svc, x.day);
    if ((r?.rev ?? -1) !== x.rev) return "הנתונים השתנו מאז הבקשה. לדחות אותה ולבקש בקשה חדשה";
    return countBlock(w, svc(w, x.svc)!, x.day, x, r?.came);
  },
  guest: (w, a) => meeting(w, a.svc, a.day) ?? guestBlock(w, svc(w, a.svc)!, a.day, who(w, a.pid)),
  enroll: (w, a) => fits(w, a.pid, a.svc, undefined, true),
  propose: (w, a) => (a.eid && !enrol(who(w, a.pid), a.eid) ? GONE : fits(w, a.pid, a.svc, a.eid)),
  swap: (w, a) => (enrol(who(w, a.pid), a.eid)?.status === "active" ? fits(w, a.pid, a.svc, a.eid) : "השירות שרוצים להחליף כבר לא בסל"),
  leave: (w, a) => { const e = enrol(who(w, a.pid), a.eid); return e && e.status !== "ended" ? null : "השירות כבר לא בסל"; },
  cancel: (w, a) => {
    const e = enrol(who(w, a.pid), a.eid), s = e && svc(w, e.svc);
    if (!e || !s || e.status !== "active") return "השירות כבר לא בסל";
    if (a.day < w.day || !sessions(s, a.day, a.day + 1).length) return "אין מפגש ביום הזה";
    return recorded(e, a.day) ? "המפגש הזה כבר דווח או בוטל" : null;
  },
  answer: (w, a) => (enrol(who(w, a.pid), a.eid)?.status === "proposed" ? null : "ההצעה כבר לא פתוחה"),
  felt: (w, a) => (enrol(who(w, a.pid), a.eid)?.att.some((x) => x[0] === a.day && x[1] === "came") ? null : "אפשר לספר איך היה רק על מפגש שהגעת אליו"),
  book: (w, a) => (a.day >= w.day ? null : "אי אפשר לקבוע לתאריך שעבר"),
  case: (w, a) => {
    if (!nbOf(w, a.nb)) return GONE;
    if (a.svc && svc(w, a.svc)?.nb !== a.nb) return GONE;
    return a.pid && who(w, a.pid)?.nb !== a.nb ? GONE : null;
  },
  caseset: (w, a) => (w.ops.cases?.some((c) => c.id === a.id && c.done === undefined) ? null : "האירוע כבר נסגר"),
  deliver: (w, a) => { const e = enrol(who(w, a.pid), a.eid); return e?.status === "active" && e.order !== undefined ? null : "אין הזמנה שמחכה לאספקה"; },
  svcoff: (w, a) => {
    const s = svc(w, a.svc);
    if (!s) return GONE;
    if (s.off?.includes(a.day)) return "המפגש כבר בוטל";
    return a.day >= w.day && sessions(s, a.day, a.day + 1).length ? null : "אין מפגש ביום הזה";
  },
  family: (w, a) => (who(w, a.pid)?.family ? null : "לא רשום בן משפחה"),
  talk: (w, a) => {
    const p = who(w, a.pid)!;
    for (const f of a.fixes) {
      if (f.k === "refer") continue;
      if (!svc(w, f.svc)) return GONE;
      if (f.k === "swap" && !enrol(p, f.eid)) return GONE;
      // אותם תנאים כמו בהרשמה רגילה: בין היתר, לא שתי קבוצות באותה שעה
      if (f.k === "add" || f.k === "swap") {
        const no = fits(w, a.pid, f.svc, f.k === "swap" ? f.eid : undefined, true);
        if (no) return no;
      }
      if ((f.k === "buddy" || f.k === "escort" || f.k === "remind") && !p.enr.some((e) => e.svc === f.svc && (e.status === "active" || e.status === "proposed"))) return "השירות לא בסל, ולכן אין למה להוסיף";
      if (f.k === "escort" && !comp(w, p.comp)) return "אין מלווה משובצת";
    }
    return null;
  },
  dismiss: (_, a) => (Object.hasOwn(T, a.tpl) ? null : GONE),
  asked: (_, a) => (Object.hasOwn(T, a.tpl) ? null : GONE),
  track: (w, a) => {
    const p = who(w, a.pid)!;
    return a.k === "light" && p.track?.k !== "light" && !canLight(w, p) ? "עוד אי אפשר לעבור לליווי מצומצם" : null;
  },
  disc: (w, a) => {
    const p = who(w, a.pid)!;
    return discLevel(w, p, a.pct) !== "comp" && w.ops.req?.some((r) => r.pid === p.id && r.k === "disc" && r.st === "open") ? "כבר יש בקשת הנחה פתוחה" : null;
  },
  appeal: (w, a) => (w.ops.req?.some((r) => r.pid === a.pid && r.k === "appeal" && r.st === "open") ? "כבר יש ערר פתוח" : null),
  meal: (w, a) => mealBlock(w, who(w, a.pid)!) || null,
  contrib: (w, a) => {
    const p = who(w, a.pid)!;
    const n = Math.min(contribLeft(w, p) ?? 0, w.rules.policy.contrib ?? 0);
    return n > 0 && fund(w, p.nb).free >= n ? null : "אין כרגע נקודות תרומה: הכלל לא פעיל, התקרה מלאה או תקציב הקהילה נגמר";
  },
  suggest: (w, a) => (!(nbOf(w, a.nb) && (a.tpl === "new" || Object.hasOwn(T, a.tpl))) ? GONE : a.role === "provider" && w.ops.sug?.some((x) => x.nb === a.nb && x.tpl === a.tpl && x.by === a.name && (x.st === "open" || x.st === "committee")) ? "ההצעה כבר נשלחה" : null),
  decide: (w, a) => {
    const [kind, nb, tpl] = a.key.split("|");
    if (a.choice === "later") return null;
    if (kind === "open") return nbOf(w, nb ?? "") && Object.hasOwn(T, tpl ?? "") ? null : GONE;
    if (kind === "load" || kind === "cancel") return nbOf(w, nb ?? "") ? null : GONE;
    return kind === "learn" ? null : GONE;
  },
  view: (w, a) => (w.log.some((l) => l.day === w.day && l.kind === "view" && l.pid === a.pid) ? "" : null),
  hospital: (w, a) => {
    const p = who(w, a.pid)!;
    if (a.on) return p.hospital === undefined ? null : "האשפוז כבר רשום";
    return p.hospital !== undefined ? null : "לא רשום אשפוז";
  },
  import: (w, a) => {
    if (!nbOf(w, a.nb)) return GONE;
    const have = new Set(w.people.map((p) => p.ext).filter(Boolean));
    if (new Set(a.rows.map((r) => r.ext)).size !== a.rows.length) return "אותו מזהה מופיע בקובץ יותר מפעם אחת";
    for (const u of a.upd ?? []) {
      if (u.phone === undefined) continue;
      if (!PHONE_OK.test(u.phone)) return BAD_PHONE;
      const p = w.people.find((x) => x.ext === u.ext);
      if (p?.phoneSet !== undefined && p.phone !== u.phone) return "טלפון שעודכן ביד לא מוחלף מקובץ. לרענן ולקלוט שוב";
    }
    return a.rows.some((r) => !have.has(r.ext)) || a.upd?.some((u) => have.has(u.ext)) ? null : "אין בקובץ אנשים חדשים או שינויים";
  },
  reqset: (w, a) => (w.ops.req?.some((r) => r.id === a.id && r.st === "open" && who(w, r.pid)) ? null : "הבקשה כבר טופלה"),
  sugset: (w, a) => {
    const x = w.ops.sug?.find((y) => y.id === a.id);
    if (!x || x.st === "ok" || x.st === "no") return "ההצעה כבר טופלה";
    return a.res === "ok" && x.tpl === "new" && x.st !== "committee" ? "סוג שירות חדש עובר קודם לוועדת הסל" : null;
  },
  comm: (w, a) => (nbOf(w, a.nb) && a.sum <= fund(w, a.nb).free ? null : "הסכום גדול ממה שנשאר בתקציב הקהילה"),
  compend: (w, a) => (comp(w, a.comp) ? null : GONE),
  assign: (w, a) => (a.moves.every(([pid, cid]) => who(w, pid) && comp(w, cid)?.nb === who(w, pid)!.nb) ? null : "אפשר לשבץ רק למלווה מאותה שכונה"),
  compadd: (w, a) => (nbOf(w, a.nb) ? null : GONE),
  away: (w, a) => {
    const c = comp(w, a.comp), v = comp(w, a.cover);
    if (!c || !v || c === v) return "צריך לבחור מחליפה אחרת";
    return a.until >= w.day ? null : "תאריך החזרה כבר עבר";
  },
  back: (w, a) => (comp(w, a.comp)?.away ? null : "לא רשומה היעדרות"),
  prov: (w, a) => (provOf(w, a.name) ? "כבר יש מפעיל בשם הזה" : null),
  provdoc: (w, a) => {
    const p = w.ops.prov.find((x) => x.id === a.id);
    if (!p) return GONE;
    if (a.until === null) return p.docs[a.doc] === undefined ? "אין מסמך לבטל" : null;
    return a.until <= w.day + DOC_AHEAD && a.until >= w.day - DOC_AHEAD ? null : "התאריך רחוק מדי. תוקף עד חמש שנים";
  },
  svcadd: (w, a) => {
    const p = provOf(w, a.provider), n = nbOf(w, a.nb), k = Object.hasOwn(T, a.tpl) ? T[a.tpl] : w.catalog?.find((t) => t.key === a.tpl);
    if (!p || !n || !k) return GONE;
    if (!n.setup && !ready(w, p)) return "למפעיל חסרים מסמכים בתוקף";
    if (!(HOUR.test(a.hour) || (k.kind === "product" && a.hour === ""))) return "השעה לא תקינה";
    if (k.kind !== "product" && !a.days.length) return "צריך לבחור יום";
    if (new Set(a.days).size !== a.days.length) return "אותו יום נבחר פעמיים";
    return !n.setup && a.start < w.day ? "אי אפשר לפתוח קבוצה בתאריך שעבר" : null;
  },
  svcmove: (w, a) => moveBlock(w, a),
  catalog: (_, a) => {
    if (!a.rows.length) return "אין שורות תקינות לקלוט";
    return new Set(a.rows.map((r) => r.code)).size === a.rows.length ? null : "אותו קוד מופיע פעמיים";
  },
  edit: (w, a) => {
    const p = who(w, a.pid);
    if (!p) return GONE;
    if (a.phone !== undefined && !PHONE_OK.test(a.phone)) return BAD_PHONE;
    const c = a.contact;
    if (c && !c.name.trim() && (c.rel.trim() || c.phone)) return "צריך שם לאיש הקשר";
    if (c?.name.trim() && !PHONE_OK.test(c.phone)) return `${BAD_PHONE} (איש הקשר)`;
    const same = (a.phone ?? p.phone) === p.phone && (a.address ?? p.address ?? "") === (p.address ?? "") && (a.lang ?? p.lang) === p.lang
      && (!c || (c.name ? c.name === p.contact?.name && c.rel === p.contact.rel && c.phone === p.contact.phone : !p.contact));
    return same ? "אין שינוי מול מה שכבר רשום" : null;
  },
  svcset: (w, a) => {
    const s = svc(w, a.id);
    if (!s) return GONE;
    if (s.next && a.status) return "כבר קבוע שינוי לקבוצה הזאת";
    if ((a.status === undefined) === (a.cap === undefined)) return "צריך לבחור שינוי אחד";
    if (a.cap !== undefined) return a.cap >= s.taken ? null : `יש ${s.taken} רשומים. אי אפשר לרדת מתחת לזה`;
    if (a.status === "open") {
      if (!s.status) return "הקבוצה כבר פעילה";
      const p = provOf(w, s.provider);
      return p && !ready(w, p) ? "למפעיל חסרים מסמכים בתוקף" : null;
    }
    return s.status === a.status || s.status === "closed" ? "הקבוצה כבר במצב הזה" : null;
  },
  nbadd: (w, a) => {
    if (w.nbs.some((n) => n.name === a.name)) return "כבר יש שכונה בשם הזה";
    if (a.copy && !nbOf(w, a.copy)) return GONE;
    return a.opens > w.day ? null : "תאריך הפתיחה צריך להיות בעתיד";
  },
  nbcheck: (w, a) => {
    const n = nbOf(w, a.nb);
    if (!n?.setup) return "השכונה כבר נפתחה";
    const g = gates(w, n).find((x) => x.k === a.k);
    if (!g?.manual) return "התנאי הזה מחושב לבד ולא מאושר ידנית";
    return (n.setup.checks[a.k] !== undefined) === a.on ? "אין שינוי" : null;
  },
  nbopen: (w, a) => {
    const n = nbOf(w, a.nb);
    if (!n?.setup) return "השכונה כבר נפתחה";
    const g = gates(w, n).find((x) => !x.done);
    return g ? `עוד לא אפשר לפתוח: ${g.name}. ${g.now}` : null;
  },
};

export function refuse(w: World, a: Action, u: User): string | null {
  const f = RULES[a.t] as ((w: World, a: Action, u: User) => string | null) | undefined;
  return f ? f(w, a, u) : null;
}
/** מה אומרים למשתמש אחרי שהפעולה נשמרה */
export function said(a: Action): string {
  switch (a.t) {
    case "report": case "fix": return a.came.length === 1 ? "נשמר, אחד הגיע" : `נשמר, ${a.came.length} הגיעו`;
    case "fixask": return "הבקשה נשלחה לרכזת";
    case "fixset": return a.ok ? "התיקון אושר" : "הבקשה נדחתה";
    case "guest": return "האורח שויך, וההגעה נרשמה";
    case "edit": return "הפרטים עודכנו";
    case "catalog": return `נקלטו ${a.rows.length} סוגי שירות`;
    case "import": return `נקלטו ${a.rows.length} אנשים חדשים${a.upd?.length ? `, עודכנו ${a.upd.length}` : ""}${a.bad ? `. ${a.bad} שורות לתיקון` : ""}`;
    case "svcmove": return `השינוי נקבע מ-${dm(a.from)}. לנרשמים נרשם עדכון בתיק`;
    case "verify": return a.came ? "נרשם, תודה" : "נרשמה אי התאמה. הרכזת תבדוק";
    case "verifyset": return a.res === "removed" ? "ההגעה הוסרה מהמפגש" : "ההגעה נשארת, והמפגש חוזר לתשלום";
    case "approve": return "אושר לתשלום";
    case "transfer": return a.ok ? "נרשם שהתשלום בוצע" : "נרשם שהתשלום חזר";
    default: return "נשמר";
  }
}
