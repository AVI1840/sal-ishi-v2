// מצב אחד למסכים. מאחוריו אחד משניים: השרת, או הדפדפן הזה בגרסת הקישור. המסך לא יודע מי מהם.
import { useMemo, useSyncExternalStore } from "react";
import type { User } from "@sal-ishi/engine/access";
import { empty } from "@sal-ishi/engine/rules";
import type { Action, World } from "@sal-ishi/engine/types";
import { enter, leave, net, REMOTE, sendRemote, users as devUsers, ways } from "./link";
import { KEY, Local } from "./local";

const ME = "sal-ishi-field-me";
const blank = empty(0);
let version = 0;
const subs = new Set<() => void>();
export const emit = () => {
  version++;
  subs.forEach((f) => f());
};

let local: Local | null = null;
let people: User[] = [];
/** מה שהמשתמש רואה בגרסת הקישור: רק מה שהתפקיד שלו רואה גם מול השרת */
const show = () => { net.world = local && net.me ? local.view(net.me) : null; emit(); };
const remember = (id: string) => { try { if (id) sessionStorage.setItem(ME, id); else sessionStorage.removeItem(ME); } catch { /* בלי אחסון: נכנסים שוב אחרי רענון */ } };

/** פותח את החיבור פעם אחת, ומחזיר את מי שכבר היה מחובר בלשונית הזאת */
export async function boot() {
  if (REMOTE) return enter(null, emit);
  const data = (await import("virtual:practice")).default!;
  let store: Storage | Pick<Storage, "getItem" | "setItem" | "removeItem"> = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  try { store = localStorage; } catch { /* אחסון חסום: ממשיכים בזיכרון */ }
  local = new Local(data.world, store);
  people = data.users;
  net.demo = true;
  // חלון נוסף באותו מכשיר
  addEventListener("storage", (e) => { if (e.key === KEY) { local!.load(); show(); } });
  let id: string | null = null;
  try { id = sessionStorage.getItem(ME); } catch { /* אין אחסון */ }
  net.me = people.find((u) => u.id === id) ?? null;
  show();
}
/** מי יכול להיכנס כאן, ואם יש כניסה ארגונית */
export async function door(): Promise<{ users: { id: string; name: string; role: string }[]; sso: boolean }> {
  if (!REMOTE) return { users: people, sso: false };
  const x = await ways();
  return { users: x.dev ? await devUsers() : [], sso: x.sso };
}
export async function signIn(id: string) {
  if (REMOTE) return enter(id, emit);
  net.me = people.find((u) => u.id === id) ?? null;
  net.error = "";
  remember(net.me?.id ?? "");
  show();
}
export async function signOut() {
  if (REMOTE) return leave(emit);
  net.me = null;
  remember("");
  show();
}
/** רק בגרסת הקישור: חזרה ליום הפתיחה, לכל התפקידים */
export function restart() {
  local?.restart();
  show();
}

export function act(a: Action) {
  if (REMOTE) return sendRemote(a, emit);
  if (!local || !net.me) return;
  const r = local.act(net.me, a);
  net.error = r.ok ? "" : r.why;
  show();
}
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export function useWorld(): World {
  useSyncExternalStore(sub, () => version);
  return net.world ?? blank;
}
/** חישוב שמתעדכן רק כשהעולם או התלויות משתנים */
export function useCalc<X>(f: (w: World) => X, deps: unknown[] = []): X {
  const v = useSyncExternalStore(sub, () => version);
  return useMemo(() => f(net.world ?? blank), [v, ...deps]);
}
