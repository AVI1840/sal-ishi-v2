// לאן נשמרות הפעולות. שלושה מקומות, ממשק אחד: הדפדפן הזה, יומן משותף בין מכשירים, או השרת.
import type { User } from "@sal-ishi/engine/access";
import type { languages } from "@sal-ishi/engine/languages";
import { describeAction, preview, remap, shiftId } from "@sal-ishi/engine/offline";
import type { Action, World } from "@sal-ishi/engine/types";
import { today } from "@sal-ishi/engine/util";

/** בנייה לייצור (VITE_API=1) עובדת רק מול השרת, ולא כוללת נתוני הדגמה */
export const REMOTE = import.meta.env.VITE_API === "1";
export interface Me extends User {}
/** פעולה שנשלחה ולא נקלטה. נשארת על המסך עד שמי שעשה אותה ראה */
export interface Lost { id: string; what: string; say: string }
export interface Server {
  me: Me | null;
  world: World | null;
  demo: boolean;
  /** שורה קבועה בכותרת, למשל שאלה נתוני תרגול */
  note: string;
  /** פעולות שעוד לא אושרו בשרת */
  waiting: number;
  /** אין חיבור לשרת. העבודה נמשכת מהמכשיר */
  offline: boolean;
  lost: Lost[];
  /** מה לא עבר ומה עושים. ריק כשאין תקלה */
  error: string;
  /** מה בוצע בפעולה האחרונה, ומונה כדי שאותו משפט יוצג שוב */
  done: string;
  said: number;
  /** ביטול הפעולה האחרונה, כל עוד היא לא נרשמה */
  undo: (() => void) | null;
  /** הרשויות שהמשתמש רשאי לעבור ביניהן, והרשות הפתוחה. ריק כשהמערכת לא מחולקת */
  auths: { all: string[]; cur: string };
  /** השפות שהשרת מתיר להציג. null: גרסת הקישור, שבה הכול מוצג כטיוטה */
  langs: ReturnType<typeof languages> | null;
}
export const net: Server = { me: null, world: null, demo: false, note: "", waiting: 0, offline: false, lost: [], error: "", done: "", said: 0, undo: null, auths: { all: [], cur: "" }, langs: null };

/** מלוות ומפעילים עובדים בשטח, ולכן רק להם נשמרת תמונה במכשיר */
const FIELD = new Set(["companion", "provider"]);
/** כמה זמן תמונה שמורה נפתחת בלי רשת. מספיק לסוף שבוע, ולא יותר: יש בה פרטים של אנשים */
export const KEEP_HOURS = 72;
const TIMEOUT = 8000;

const get = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; } };
const put = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* בלי אחסון: נשאר בזיכרון */ } };

/** late: לא נשלחה מיד, ולכן אם תידחה צריך לשמור אותה ולהראות */
interface Item { id: string; a: Action; u: string; from: number; made: string[]; late?: boolean; quiet?: boolean }
let queue: Item[] = [];
/** התמונה האחרונה מהשרת, בלי מה שעוד מחכה */
let base: World | null = null;
/** מזהים שנוצרו במכשיר והשרת נתן להם מספר אחר, עד הרענון הבא */
let alias: Record<string, string> = {};
let going = false;
const lane = (uid: string) => `sal-left:${uid}`;
/** פעולות שכבר טופלו כאן, כדי ששמירה לא תחזיר אותן מלשונית אחרת */
const handled = new Set<string>();
/** שומר בלי לדרוס את מה שלשונית אחרת הוסיפה. שליחה כפולה לא מזיקה, כי לכל פעולה מזהה */
const keep = () => {
  if (net.me) {
    const mine = new Set(queue.map((x) => x.id));
    queue = [...queue, ...(get<Item[]>(lane(net.me.id)) ?? []).filter((x) => !mine.has(x.id) && !handled.has(x.id))];
    put(lane(net.me.id), queue.length ? queue : null);
  }
  net.waiting = queue.length;
};
const keepLost = () => { if (net.me) put(`sal-lost:${net.me.id}`, net.lost.length ? net.lost : null); };
export const seen = (id: string) => { net.lost = net.lost.filter((x) => x.id !== id); keepLost(); };

const json = async <T>(r: Response): Promise<T> => {
  if (!r.ok) {
    const b = (await r.json().catch(() => ({}))) as { say?: string };
    throw Object.assign(new Error(String(r.status)), { status: r.status, say: b.say });
  }
  return (await r.json()) as T;
};
const call = (url: string, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });
export const users = () => fetch("/api/dev-users").then((r) => (r.ok ? (r.json() as Promise<{ id: string; name: string; role: string }[]>) : []));
export const ways = () => fetch("/api/login-ways").then((r) => json<{ dev: boolean; sso: boolean }>(r));
export interface Row { id: string; name: string; role: string; scope: Record<string, unknown>; active: boolean }
export const listUsers = () => fetch("/api/users").then((r) => json<Row[]>(r));
export const saveUser = (x: Row) => fetch("/api/users", { method: "POST", body: JSON.stringify(x) }).then((r) => json<object>(r));

export const saveUsers = (rows: Row[]) => fetch("/api/users/batch", { method: "POST", body: JSON.stringify({ rows }) }).then((r) => json<{ saved: number }>(r));
export const invite = (pid: string, off: boolean) => call("/api/invite", { method: "POST", body: JSON.stringify({ pid, off }) }).then((r) => json<{ path?: string }>(r));
const atAuth = (path: string, auth: string) => (auth ? `${path}?a=${encodeURIComponent(auth)}` : path);
export const linkSend = (token: string, auth: string) => call(atAuth("/api/link/code", auth), { method: "POST", body: JSON.stringify({ token }) }).then((r) => json<{ hint: string }>(r));
export const linkEnter = (token: string, code: string, auth: string) => call(atAuth("/api/link/enter", auth), { method: "POST", body: JSON.stringify({ token, code }) }).then((r) => json<Me>(r));

/** התשובה לפעולה: מה בוצע, או מה לא עבר. say ריק: אין מה לומר */
export function answer(ok: boolean, say: string) {
  net.undo = null;
  net.error = ok ? "" : say;
  net.done = ok ? say : "";
  net.said++;
}

/** המסך: התמונה מהשרת, ועליה מה שעוד מחכה, באותם כללים */
function show() {
  if (!base || !net.me) net.world = null;
  else if (!FIELD.has(net.me.role) || (!queue.length && !net.offline)) net.world = base;
  else net.world = preview(base, net.me, queue.map((x) => x.a), net.demo ? undefined : today(), net.demo).world;
}

/** נשלח לפי הסדר. ניתוק: ממתין ומנסה שוב עם אותו מזהה, ולכן פעולה לא נרשמת פעמיים */
export function sendRemote(a: Action, changed: () => void, quiet = false) {
  if (!net.me) return;
  const x = remap(a, alias);
  let from = 0, made: string[] = [];
  if (base && FIELD.has(net.me.role)) {
    const all = preview(base, net.me, [...queue.map((y) => y.a), x], net.demo ? undefined : today(), net.demo).results;
    const r = all[all.length - 1]!;
    // בלי רשת הכללים במכשיר אומרים מיד מה לא יעבור
    if (!r.ok && net.offline) { answer(false, r.say); return changed(); }
    ({ from, made } = r);
  }
  queue.push({ id: crypto.randomUUID(), a: x, u: net.me.id, from, made, ...(net.offline ? { late: true } : {}), ...(quiet ? { quiet } : {}) });
  keep();
  if (net.offline && x.t !== "view" && !quiet) answer(true, "נשמר במכשיר, יישלח כשתהיה רשת");
  show();
  changed();
  void drain(changed);
}

/** שומר פעולה בתור של משתמש שכבר לא מחובר */
export function stash(uid: string, a: Action) {
  put(lane(uid), [...(get<Item[]>(lane(uid)) ?? []), { id: crypto.randomUUID(), a, u: uid, from: 0, made: [], late: true } satisfies Item]);
}

async function drain(changed: () => void) {
  if (going || !net.me) return;
  going = true;
  const me = net.me.id;
  while (queue.length && net.me?.id === me) {
    const x = queue[0]!;
    try {
      const out = await json<{ say?: string; from?: number }>(await call("/api/actions", { method: "POST", body: JSON.stringify({ id: x.id, a: x.a }) }));
      handled.add(queue.shift()!.id);
      net.offline = false;
      // הפעולה נרשמה בשרת עם מזהים אחרים מאלה שהוצגו: מה שמחכה אחריה מתעדכן
      if (out.from !== undefined && x.made.length && out.from !== x.from) {
        const map = Object.fromEntries(x.made.map((id) => [id, shiftId(id, out.from! - x.from)]));
        Object.assign(alias, map);
        queue = queue.map((y) => ({ ...y, a: remap(y.a, map) }));
      }
      if (x.a.t !== "view" && !x.quiet && !x.late) answer(true, out.say ?? "");
      if (x.late && !queue.length) answer(true, "מה שחיכה נשלח");
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 403 || st === 400 || st === 422) {
        handled.add(queue.shift()!.id);
        const say = (e as { say?: string }).say ?? "הפעולה לא בוצעה";
        if (x.late && base) { net.lost = [...net.lost, { id: x.id, what: describeAction(base, x.a), say }]; keepLost(); }
        else answer(false, say);
      } else if (st === 401) { net.me = null; break; }
      else {
        net.offline = true;
        queue = queue.map((y) => ({ ...y, late: true }));
        keep();
        show();
        changed();
        await new Promise((r) => setTimeout(r, 2500));
        continue;
      }
    }
    keep();
  }
  going = false;
  if (net.me) await pull(changed);
  else changed();
}

interface Cache { at: number; me: Me; world: World; demo: boolean }
export async function pull(changed: () => void) {
  try {
    const x = await json<{ world: World; demo: boolean; langs?: Server["langs"] }>(await call("/api/world"));
    net.langs = x.langs ?? null;
    base = x.world;
    net.demo = x.demo;
    net.offline = false;
    if (!queue.length) alias = {};
    if (net.me && FIELD.has(net.me.role)) put("sal-view", { at: Date.now(), me: net.me, world: base, demo: x.demo } satisfies Cache);
    else put("sal-view", null);
  } catch (e) {
    if ((e as { status?: number }).status === 401) net.me = null;
    else away(changed);
  }
  show();
  changed();
}
/** מעבר לרשות אחרת. מחכה שכל הפעולות של הרשות הנוכחית יישלחו */
export async function toAuth(to: string, changed: () => void) {
  if (queue.length || to === net.auths.cur) return;
  await fetch(`/api/auths?to=${encodeURIComponent(to)}`, { method: "POST" }).then((r) => json(r)).catch(() => { net.error = "אין חיבור. לנסות שוב"; });
  await enter(null, changed);
}
let stream: EventSource | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
/** בלי רשת: בודקים כל כמה שניות אם חזרה */
function away(changed: () => void) {
  net.offline = true;
  retry ??= setTimeout(() => {
    retry = null;
    if (net.offline) void enter(null, changed);
  }, 4000);
}
export async function enter(user: string | null, changed: () => void) {
  if (user) await fetch("/api/login", { method: "POST", body: JSON.stringify({ user }) });
  // יציאה שנעשתה בלי רשת מושלמת לפני כל דבר אחר
  if (!user && get("sal-out")) await call("/api/logout", { method: "POST" }).then(() => put("sal-out", null)).catch(() => {});
  if (user) put("sal-out", null);
  let me: Me | null = null;
  try {
    const r = await call("/api/me");
    if (r.ok) me = (await r.json()) as Me;
    else if (r.status !== 401) throw new Error(String(r.status));
  } catch {
    // אין שרת: נפתחת התמונה האחרונה שנשמרה במכשיר, אם היא לא ישנה מדי
    const c = get<Cache>("sal-view");
    if (c && Date.now() - c.at < KEEP_HOURS * 36e5 && !get("sal-out")) {
      if (net.me?.id !== c.me.id) open(c.me);
      base = c.world;
      net.demo = c.demo;
    } else { put("sal-view", null); net.me = null; }
    away(changed);
    show();
    return changed();
  }
  if (!me) { net.me = null; net.offline = false; return changed(); }
  open(me);
  net.auths = await call("/api/auths").then((r) => json<Server["auths"]>(r)).catch(() => ({ all: [], cur: "" }));
  await pull(changed);
  if (queue.length) void drain(changed);
  listen(changed);
}
function open(me: Me) {
  net.me = me;
  queue = get<Item[]>(lane(me.id)) ?? [];
  // מה שנשאר מפעם קודמת לא נשלח מיד, ולכן אם יידחה הוא יוצג
  queue = queue.map((x) => ({ ...x, late: true }));
  net.lost = get<Lost[]>(`sal-lost:${me.id}`) ?? [];
  net.waiting = queue.length;
}
function listen(changed: () => void) {
  stream?.close();
  stream = new EventSource("/api/stream");
  let first = true;
  let soon = false;
  // הרבה שינויים ברצף מביאים רענון אחד, בזמן מעט שונה בכל מסך
  stream.onmessage = () => {
    if (first) { first = false; return; }
    if (soon) return;
    soon = true;
    setTimeout(() => { soon = false; if (!going) void pull(changed); }, 400 + Math.random() * 1000);
  };
}
export async function leave(changed: () => void) {
  stream?.close();
  try { await call("/api/logout", { method: "POST" }); } catch { put("sal-out", 1); }
  // התמונה נמחקת. פעולות שעוד לא נשלחו נשארות לאותו משתמש, ויישלחו בכניסה הבאה שלו
  put("sal-view", null);
  net.me = null;
  net.world = null;
  net.offline = false;
  net.lost = [];
  net.waiting = 0;
  queue = [];
  base = null;
  alias = {};
  changed();
}
