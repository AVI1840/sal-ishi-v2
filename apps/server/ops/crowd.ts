// הקמת שכונות ואנשים למבחן עומס, וקהל שעובד עליהן בבת אחת דרך הרשת. הכול בדוי.
import { randomUUID } from "node:crypto";
import type { User } from "@sal-ishi/engine/access";
import { rosterOn } from "@sal-ishi/engine/attendance";
import { TPL } from "@sal-ishi/engine/data";
import type { Action, Intake } from "@sal-ishi/engine/types";
import { wd } from "@sal-ishi/engine/util";
import { sign } from "../src/auth";
import { Refused, type Service } from "../src/service";

export const pick = <X,>(xs: X[], i: number) => xs[((i % xs.length) + xs.length) % xs.length]!;
const HQ: User = { id: "hq", name: "ניהול", role: "ops", hq: true };

/** מקים שכונות דרך הפעולות הרגילות: מפעילים, שירותים, צוות, קובץ זכאות, שיבוץ, היכרות ושלוש הרשמות לאדם */
export async function build(s: Service, o: { people: number; nbs: number; provs: number; tag: string; auth: (n: number) => string }) {
  const go = (a: Action, u = HQ) => s.act(u, a);
  const day = s.world.day;
  const per = Math.ceil(o.people / o.nbs);
  for (let i = 0; i < o.provs; i++) {
    await go({ t: "prov", name: `מפעיל ${o.tag}${i}` });
    for (const doc of ["agreement", "insurance", "staff", "access", "training"] as const) await go({ t: "provdoc", id: s.world.ops.prov[i]!.id, doc, until: day + 365 });
  }
  const kinds = TPL.filter((t) => t.cat !== "qol" && !t.gated);
  for (let n = 0; n < o.nbs; n++) {
    await go({ t: "nbadd", name: `שכונה ${o.tag}${n}`, n: per, opens: day + 30, lang: "עברית", auth: o.auth(n) });
    const nb = s.world.nbs[n]!.id;
    // מספיק מקומות לשלוש הרשמות לאדם: קבוצות נוספות מכל סוג בשכונה גדולה
    for (let g = 0; g < Math.max(1, Math.ceil((per * 3) / (kinds.length * 200))); g++)
      for (const [i, t] of kinds.entries()) await go({ t: "svcadd", nb, tpl: t.key, provider: `מפעיל ${o.tag}${(n * 7 + i + g) % o.provs}`, days: t.kind === "product" ? [] : [(i + n + g) % 5], hour: t.kind === "product" ? "" : `${String(9 + ((i + g) % 7)).padStart(2, "0")}:00`, place: "מרכז", walk: 5, cap: 200, start: day });
    for (let c = 0; c < Math.max(2, Math.ceil(per / 75)); c++) await go({ t: "compadd", nb, name: `מלווה ${o.tag}${n}-${c}` });
    const all: Intake[] = Array.from({ length: per }, (_, i) => ({ ext: `L${o.tag}${n}-${i}`, first: "בדיקה", last: String(i), g: i % 2 ? "f" : "m", age: 70 + (i % 25), level: ((i % 3) + 1) as 1 | 2 | 3, lang: "עברית", phone: "0500000000", alone: i % 2 === 0, mobility: "walk" }));
    await go({ t: "import", nb, file: "load", rows: all, bad: 0 });
    const cs = s.world.comps.filter((c) => c.nb === nb);
    await go({ t: "assign", moves: s.world.people.filter((p) => p.nb === nb).map((p, i) => [p.id, pick(cs, i).id]) });
    for (const k of ["deal", "privacy", "train", "drill"]) await go({ t: "nbcheck", nb, k, on: true });
    await go({ t: "nbopen", nb });
  }
  const by = new Map(s.world.nbs.map((n) => [n.id, s.world.services.filter((x) => x.nb === n.id && x.days.length)]));
  for (const [i, p] of s.world.people.slice().entries()) {
    const u: User = { id: "c", name: "מלווה", role: "companion", comp: p.comp };
    await go({ t: "welcome", pid: p.id, goals: ["people", "move"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "app" }, u);
    // עד שלוש הרשמות. מה שהכללים דוחים (מעל הסל, אותה שעה, קבוצה מלאה) מדלגים אל הבאה
    for (let k = 0, got = 0; got < 3 && k < 12; k++) {
      try { await go({ t: "enroll", pid: p.id, svc: pick(by.get(p.nb)!, i + k * 5).id, role: "companion" }, u); got++; }
      catch (e) { if (!(e instanceof Refused)) throw e; }
    }
  }
  return s.world.nbs.filter((n) => n.setup).length;
}
/** המשתמשים של רשות אחת: כל המלוות והמפעילים, רכז לכל שכונה, ודגימה של אזרחים */
export const staff = (s: Service, citizens: number, auth?: string): User[] => [
  ...s.world.comps.map((c): User => ({ id: `u-${c.id}`, name: c.name, role: "companion", comp: c.id, auth })),
  ...s.world.ops.prov.map((p): User => ({ id: `u-${p.id}`, name: p.name, role: "provider", prov: p.name, auth })),
  ...s.world.nbs.map((n): User => ({ id: `u-${n.id}`, name: n.name, role: "ops", nbs: [n.id], auth })),
  ...s.world.people.slice(0, citizens).map((p): User => ({ id: `u-${p.id}`, name: p.id, role: "citizen", pid: p.id, auth })),
];
/** מה כל משתמש לוחץ, לפי התפקיד שלו */
export function clicks(s: Service) {
  const mine = new Map<string, string[]>();
  for (const p of s.world.people) (mine.get(p.comp) ?? mine.set(p.comp, []).get(p.comp)!).push(p.id);
  // המפעיל מדווח על מפגשי היום: בפעם הראשונה דיווח, ואחר כך תיקון
  const day = s.world.day;
  const runs = new Map<string, string[]>();
  for (const x of s.world.services) if (x.days.includes(wd(day))) (runs.get(x.provider) ?? runs.set(x.provider, []).get(x.provider)!).push(x.id);
  const rev = new Map<string, number>();
  return (u: User, i: number): Action | null => {
    if (u.role === "companion") { const pid = pick(mine.get(u.comp!) ?? [""], i * 7); return i % 3 ? { t: "talk", pid, note: "שיחה במבחן עומס", barriers: [], fixes: [], consent: "voice" } : { t: "noanswer", pid }; }
    if (u.role === "provider") {
      const xs = runs.get(u.prov!);
      if (!xs) return null;
      const svc = pick(xs, i);
      const all = rosterOn(s.world, svc, day).slice(0, 15).map((m) => m.e.id);
      if (!all.length) return null;
      const at = rev.get(svc) ?? 0;
      // כל תיקון משנה משהו: פעם בלי האחרון ופעם איתו
      const came = at % 2 ? all.slice(0, -1) : all;
      rev.set(svc, at + 1);
      return at ? { t: "fix", svc, day, rev: at, n: came.length, came, guests: 0, why: "מבחן עומס" } : { t: "report", svc, day, n: came.length, came, guests: 0 };
    }
    if (u.role === "citizen") return { t: "callback", pid: u.pid! };
    return u.role === "ops" && !u.hq ? { t: "nag", key: `k${i}`, who: "מפעיל 1", text: "תזכורת" } : null;
  };
}
/** מי שמחכה יותר מזה, מבחינתו המערכת לא עובדת. נספר כשגיאה */
const WAIT = 20_000;
const p = (xs: number[], q: number) => Math.round(xs.sort((a, b) => a - b)[Math.floor(xs.length * q)] ?? 0);
/** כולם עובדים יחד. כל מסך פתוח מאזין לשינויים ומתרענן כמו הדפדפן, וכל אחד לוחץ פעם בכמה שניות */
export async function drive(base: string, key: string, users: { u: User; next: (u: User, i: number) => Action | null }[], sec: number) {
  const reads: number[] = [], writes: number[] = [], wide: number[] = [];
  const bad: Record<string, number> = {};
  let bytes = 0, most = 0;
  const miss = (k: string) => { bad[k] = (bad[k] ?? 0) + 1; };
  const end = Date.now() + sec * 1000;
  const stop = new AbortController();
  const world = async (u: User) => {
    const t = performance.now();
    const r = await fetch(`${base}/api/world`, { headers: { cookie: `sal=${sign(key, u.id)}` }, signal: AbortSignal.timeout(WAIT) });
    const x = await r.text();
    (u.role === "state" || u.hq ? wide : reads).push(performance.now() - t);
    if (!r.ok) miss(`read ${r.status}`);
    bytes += x.length; most = Math.max(most, x.length);
  };
  const listen = async (u: User) => {
    const r = await fetch(`${base}/api/stream`, { headers: { cookie: `sal=${sign(key, u.id)}` }, signal: stop.signal });
    let soon = true;
    setTimeout(() => (soon = false), 500);
    for await (const _ of r.body as unknown as AsyncIterable<Uint8Array>) {
      if (soon) continue;
      soon = true;
      setTimeout(() => { if (stop.signal.aborted) return; void world(u).catch(() => miss("read net")).finally(() => (soon = false)); }, 400 + Math.random() * 1000);
    }
  };
  for (const { u } of users) void listen(u).catch(() => { if (!stop.signal.aborted) miss("stream"); });
  await Promise.all(users.map(async ({ u, next }, k) => {
    await new Promise((r) => setTimeout(r, (k * 97) % 3000));
    for (let i = 0; Date.now() < end; i++) {
      const a = next(u, i + k);
      if (a && i % 2 === 1) {
        const t = performance.now();
        const r = await fetch(`${base}/api/actions`, { method: "POST", headers: { cookie: `sal=${sign(key, u.id)}` }, body: JSON.stringify({ id: randomUUID(), a }), signal: AbortSignal.timeout(WAIT) }).catch(() => null);
        writes.push(performance.now() - t);
        if (!r) miss("write net");
        else { const said = await r.text(); if (!r.ok) miss(`write ${r.status} ${a.t} ${(JSON.parse(said) as { say?: string }).say ?? ""}`); }
      }
      await world(u).catch(() => miss("read net"));
      await new Promise((q) => setTimeout(q, u.role === "citizen" ? 5000 : 2000 + ((k * 131 + i * 37) % 2000)));
    }
  }));
  stop.abort();
  return {
    users: users.length, seconds: sec, reads: reads.length, readP50: p(reads, 0.5), readP95: p(reads, 0.95), readMax: p(reads, 0.9999), writes: writes.length, writeP50: p(writes, 0.5), writeP95: p(writes, 0.95), writeMax: p(writes, 0.9999),
    nationalReads: wide.length, nationalP50: p(wide, 0.5), nationalP95: p(wide, 0.95), errors: Object.values(bad).reduce((a, b) => a + b, 0), bad, avgKB: Math.round(bytes / Math.max(1, reads.length + wide.length) / 1024), maxKB: Math.round(most / 1024),
  };
}
