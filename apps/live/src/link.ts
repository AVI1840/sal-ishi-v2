// לאן נשמרות הפעולות. שלושה מקומות, ממשק אחד: הדפדפן הזה, יומן משותף בין מכשירים, או השרת.
import type { User } from "./engine/access";
import type { Action, World } from "./engine/types";

/** בנייה לייצור (VITE_API=1) עובדת רק מול השרת, ולא כוללת נתוני הדגמה */
export const REMOTE = import.meta.env.VITE_API === "1";
export interface Me extends User {}
export interface Server {
  me: Me | null;
  world: World | null;
  demo: boolean;
  /** פעולות שעוד לא אושרו בשרת */
  waiting: number;
  error: string;
}
export const net: Server = { me: null, world: null, demo: false, waiting: 0, error: "" };

const json = async <T>(r: Response): Promise<T> => {
  if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status });
  return (await r.json()) as T;
};
export const users = () => fetch("/api/dev-users").then((r) => (r.ok ? (r.json() as Promise<{ id: string; name: string; role: string }[]>) : []));
const queue: { id: string; a: Action }[] = [];
let going = false;

/** נשלח לפי הסדר. ניתוק: ממתין ומנסה שוב עם אותו מזהה, ולכן פעולה לא נרשמת פעמיים */
export function sendRemote(a: Action, changed: () => void) {
  queue.push({ id: crypto.randomUUID(), a });
  net.waiting = queue.length;
  changed();
  void drain(changed);
}
async function drain(changed: () => void) {
  if (going) return;
  going = true;
  while (queue.length) {
    const x = queue[0]!;
    try {
      await json(await fetch("/api/actions", { method: "POST", body: JSON.stringify(x) }));
      queue.shift();
      net.error = "";
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 403 || st === 400) { queue.shift(); net.error = "הפעולה לא מותרת לתפקיד הזה"; }
      else if (st === 401) { net.me = null; break; }
      else { net.error = "אין חיבור. הפעולות נשמרות ויישלחו לבד"; changed(); await new Promise((r) => setTimeout(r, 2500)); }
    }
    net.waiting = queue.length;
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
let stream: EventSource | null = null;
export async function enter(user: string | null, changed: () => void) {
  if (user) await fetch("/api/login", { method: "POST", body: JSON.stringify({ user }) });
  net.me = await fetch("/api/me").then((r) => (r.ok ? (r.json() as Promise<Me>) : null)).catch(() => null);
  if (!net.me) return changed();
  await pull(changed);
  stream?.close();
  stream = new EventSource("/api/stream");
  let first = true;
  stream.onmessage = () => { if (first) first = false; else if (!going) void pull(changed); };
}
export async function leave(changed: () => void) {
  stream?.close();
  await fetch("/api/logout", { method: "POST" });
  net.me = null;
  net.world = null;
  changed();
}

// יומן משותף: כשהעמוד נפתח במקום שיש בו אחסון משותף, כל המכשירים רואים אותן פעולות
interface Snap { docs: { id: string; data(): Record<string, unknown> | undefined }[]; metadata: { fromCache: boolean } }
interface Col { doc(id: string): { set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> }; limit(n: number): { onSnapshot(f: (s: Snap) => void, e: () => void): () => void } }
export interface Shared {
  add(i: number, a: Action): void;
  drop(ids: string[]): void;
}
export async function share(got: (xs: { id: string; a: Action }[]) => void): Promise<Shared | null> {
  const host = (globalThis as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (!host?.use) return null;
  const db = (await host.use("db").catch(() => null)) as { collection(p: string): Col } | null;
  if (!db) return null;
  const c = db.collection("log3");
  let line: Promise<unknown> = Promise.resolve();
  let mine = 0;
  let last: { id: string; a: Action }[] | null = null;
  const tell = () => { if (last && !mine) got(last); };
  c.limit(1000).onSnapshot((s) => { if (!s.metadata.fromCache) { last = s.docs.map((d) => ({ id: d.id, a: JSON.parse(String(d.data()!.a)) as Action })); tell(); } }, () => {});
  return {
    add: (i, a) => {
      mine++;
      line = line.then(() => c.doc(`${String(i).padStart(5, "0")}-${crypto.randomUUID().slice(0, 6)}`).set({ a: JSON.stringify(a) })).catch(() => {}).then(() => { mine--; tell(); });
    },
    drop: (ids) => ids.forEach((id) => void c.doc(id).delete().catch(() => {})),
  };
}
