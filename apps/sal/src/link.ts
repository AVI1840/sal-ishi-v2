// לאן נשמרות הפעולות. שלושה מקומות, ממשק אחד: הדפדפן הזה, יומן משותף בין מכשירים, או השרת.
import type { User } from "@sal-ishi/engine/access";
import type { Action, World } from "@sal-ishi/engine/types";

/** בנייה לייצור (VITE_API=1) עובדת רק מול השרת, ולא כוללת נתוני הדגמה */
export const REMOTE = import.meta.env.VITE_API === "1";
export interface Me extends User {}
export interface Server {
  me: Me | null;
  world: World | null;
  demo: boolean;
  /** שורה קבועה בכותרת, למשל שאלה נתוני תרגול */
  note: string;
  /** פעולות שעוד לא אושרו בשרת */
  waiting: number;
  /** מה לא עבר ומה עושים. ריק כשאין תקלה */
  error: string;
  /** מה בוצע בפעולה האחרונה, ומונה כדי שאותו משפט יוצג שוב */
  done: string;
  said: number;
  /** הרשויות שהמשתמש רשאי לעבור ביניהן, והרשות הפתוחה. ריק כשהמערכת לא מחולקת */
  auths: { all: string[]; cur: string };
}
export const net: Server = { me: null, world: null, demo: false, note: "", waiting: 0, error: "", done: "", said: 0, auths: { all: [], cur: "" } };

const json = async <T>(r: Response): Promise<T> => {
  if (!r.ok) {
    const b = (await r.json().catch(() => ({}))) as { say?: string };
    throw Object.assign(new Error(String(r.status)), { status: r.status, say: b.say });
  }
  return (await r.json()) as T;
};
export const users = () => fetch("/api/dev-users").then((r) => (r.ok ? (r.json() as Promise<{ id: string; name: string; role: string }[]>) : []));
export const ways = () => fetch("/api/login-ways").then((r) => json<{ dev: boolean; sso: boolean }>(r));
export interface Row { id: string; name: string; role: string; scope: Record<string, unknown>; active: boolean }
export const listUsers = () => fetch("/api/users").then((r) => json<Row[]>(r));
export const saveUser = (x: Row) => fetch("/api/users", { method: "POST", body: JSON.stringify(x) }).then((r) => json<object>(r));
/** פעולות שעוד לא נשלחו נשמרות עד סגירת הלשונית, כך שרענון או קריסה באמצע ניתוק לא מאבדים אותן */
const LEFT = "sal-left";
const queue: { id: string; a: Action; u?: string }[] = (() => { try { return JSON.parse(sessionStorage.getItem(LEFT) ?? "[]"); } catch { return []; } })();
const keep = () => { try { if (queue.length) sessionStorage.setItem(LEFT, JSON.stringify(queue)); else sessionStorage.removeItem(LEFT); } catch { /* בלי אחסון: נשאר בזיכרון */ } };
let going = false;

/** התשובה לפעולה: מה בוצע, או מה לא עבר. say ריק: אין מה לומר */
export function answer(ok: boolean, say: string) {
  net.error = ok ? "" : say;
  net.done = ok ? say : "";
  net.said++;
}

/** נשלח לפי הסדר. ניתוק: ממתין ומנסה שוב עם אותו מזהה, ולכן פעולה לא נרשמת פעמיים */
export function sendRemote(a: Action, changed: () => void) {
  queue.push({ id: crypto.randomUUID(), a, u: net.me?.id });
  keep();
  net.waiting = queue.length;
  changed();
  void drain(changed);
}
async function drain(changed: () => void) {
  if (going) return;
  going = true;
  while (queue.length) {
    const x = queue[0]!;
    // מישהו אחר נכנס באותו מכשיר: פעולות של הקודם לא נשלחות בשמו
    if (x.u && x.u !== net.me?.id) { queue.shift(); keep(); continue; }
    try {
      const res = await fetch("/api/actions", { method: "POST", body: JSON.stringify({ id: x.id, a: x.a }) });
      const out = (await res.clone().json().catch(() => ({}))) as { say?: string };
      await json(res);
      queue.shift();
      if (x.a.t !== "view") answer(true, out.say ?? "");
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 403 || st === 400 || st === 422) { queue.shift(); answer(false, (e as { say?: string }).say ?? "הפעולה לא בוצעה"); }
      else if (st === 401) { net.me = null; break; }
      else { net.error = "אין חיבור. הפעולות נשמרות ויישלחו לבד"; changed(); await new Promise((r) => setTimeout(r, 2500)); }
    }
    net.waiting = queue.length;
    keep();
  }
  going = false;
  await pull(changed);
}
export async function pull(changed: () => void) {
  try {
    const x = await json<{ world: World; demo: boolean }>(await fetch("/api/world"));
    net.world = x.world;
    net.demo = x.demo;
  } catch (e) {
    if ((e as { status?: number }).status === 401) net.me = null;
    else net.error = "אין חיבור לשרת";
  }
  changed();
}
/** מעבר לרשות אחרת. מחכה שכל הפעולות של הרשות הנוכחית יישלחו */
export async function toAuth(to: string, changed: () => void) {
  if (queue.length || to === net.auths.cur) return;
  await fetch(`/api/auths?to=${encodeURIComponent(to)}`, { method: "POST" }).then((r) => json(r)).catch(() => { net.error = "אין חיבור. לנסות שוב"; });
  await enter(null, changed);
}
let stream: EventSource | null = null;
export async function enter(user: string | null, changed: () => void) {
  if (user) await fetch("/api/login", { method: "POST", body: JSON.stringify({ user }) });
  net.me = await fetch("/api/me").then((r) => (r.ok ? (r.json() as Promise<Me>) : null)).catch(() => null);
  if (!net.me) return changed();
  net.auths = await fetch("/api/auths").then((r) => json<Server["auths"]>(r)).catch(() => ({ all: [], cur: "" }));
  if (queue.length) { net.waiting = queue.length; void drain(changed); }
  await pull(changed);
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
  await fetch("/api/logout", { method: "POST" });
  net.me = null;
  net.world = null;
  queue.length = 0;
  keep();
  changed();
}
