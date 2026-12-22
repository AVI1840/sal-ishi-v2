// מבחן עומס מול מסד ריק: מקים 10 שכונות דרך הפעולות הרגילות, ואז כל הצוות עובד בבת אחת דרך הרשת.
// הרצה: npm run load -w @sal-ishi/api -- 1000 30    (אנשים, שניות). דורש LOAD_DATABASE_URL. מוחק את המסד הזה.
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import pg from "pg";
import type { User } from "../../live/src/engine/access";
import { TPL } from "../../live/src/engine/data";
import type { Action, Intake } from "../../live/src/engine/types";
import { sign } from "../src/auth";
import { server } from "../src/http";
import { seedUsers, Service } from "../src/service";

const N = Number(process.argv[2] ?? 1000);
const SEC = Number(process.argv[3] ?? 30);
const [NBS, COMPS, PROVS, OPS, CITIZENS] = [10, Math.max(20, Math.ceil(N / 75)), 50, 10, 100];
const db = new pg.Pool({ connectionString: process.env.LOAD_DATABASE_URL, max: 10 });
await db.query("drop schema public cascade; create schema public");
const s = new Service(db, { demo: false, secret: "load" });
await s.start();
const hq: User = { id: "hq", name: "ניהול", role: "ops", hq: true };
const go = (a: Action, u = hq) => s.act(u, a);
const day = s.world.day;
const pick = <X,>(xs: X[], i: number) => xs[((i % xs.length) + xs.length) % xs.length]!;

const t0 = Date.now();
for (let i = 0; i < PROVS; i++) {
  await go({ t: "prov", name: `מפעיל ${i}` });
  for (const doc of ["agreement", "insurance", "staff", "access", "training"] as const) await go({ t: "provdoc", id: s.world.ops.prov[i]!.id, doc, until: day + 365 });
}
const kinds = TPL.filter((t) => t.cat !== "qol" && !t.gated);
for (let n = 0; n < NBS; n++) {
  await go({ t: "nbadd", name: `שכונה ${n}`, n: Math.ceil(N / NBS), opens: day + 30, lang: "עברית", auth: `רשות ${n % 5}` });
  const nb = s.world.nbs[n]!.id;
  for (const [i, t] of kinds.entries()) await go({ t: "svcadd", nb, tpl: t.key, provider: `מפעיל ${(n * 7 + i) % PROVS}`, days: t.kind === "product" ? [] : [(i + n) % 5], hour: t.kind === "product" ? "" : `${String(9 + (i % 7)).padStart(2, "0")}:00`, place: "מרכז", walk: 5, cap: 200, start: day });
  for (let c = 0; c < COMPS / NBS; c++) await go({ t: "compadd", nb, name: `מלווה ${n}-${c}` });
  const rows: Intake[] = Array.from({ length: Math.ceil(N / NBS) }, (_, i) => ({ ext: `L${n}-${i}`, first: "בדיקה", last: String(i), g: i % 2 ? "f" : "m", age: 70 + (i % 25), level: ((i % 3) + 1) as 1 | 2 | 3, lang: "עברית", phone: "0500000000", alone: i % 2 === 0, mobility: "walk" }));
  await go({ t: "import", nb, file: "load", rows, bad: 0 });
  const cs = s.world.comps.filter((c) => c.nb === nb);
  await go({ t: "assign", moves: s.world.people.filter((p) => p.nb === nb).map((p, i) => [p.id, pick(cs, i).id]) });
  for (const k of ["deal", "privacy", "train", "drill"]) await go({ t: "nbcheck", nb, k, on: true });
  await go({ t: "nbopen", nb });
}
const closed = s.world.nbs.filter((n) => n.setup).length;
for (const [i, p] of s.world.people.slice().entries()) {
  const u: User = { id: "c", name: "מלווה", role: "companion", comp: p.comp };
  await go({ t: "welcome", pid: p.id, goals: ["people", "move"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "app" }, u);
  const ss = s.world.services.filter((x) => x.nb === p.nb && x.days.length);
  for (const k of [0, 5, 9]) await go({ t: "enroll", pid: p.id, svc: pick(ss, i + k).id, role: "companion" }, u);
}
await s.act({ id: "system", name: "", role: "ops" }, { t: "rules", rules: {}, label: "" }).catch(() => {});
const built = Date.now() - t0;

const users: User[] = [
  ...s.world.comps.map((c): User => ({ id: `u-${c.id}`, name: c.name, role: "companion", comp: c.id })),
  ...s.world.ops.prov.map((p): User => ({ id: `u-${p.id}`, name: p.name, role: "provider", prov: p.name })),
  ...s.world.nbs.slice(0, OPS).map((n): User => ({ id: `u-${n.id}`, name: n.name, role: "ops", nbs: [n.id] })),
  { id: "u-hq", name: "ניהול ארצי", role: "ops", hq: true }, { id: "u-state", name: "מטה", role: "state" },
  ...s.world.people.slice(0, CITIZENS).map((p): User => ({ id: `u-${p.id}`, name: p.id, role: "citizen", pid: p.id })),
];
await seedUsers(db, users);
if (process.env.PROFILE) for (const r of ["companion", "provider", "ops", "hq", "state", "citizen"]) {
  const u = r === "hq" ? users.find((x) => x.hq)! : users.find((x) => x.role === r)!;
  const t = performance.now(); let k = 0; for (let i = 0; i < 5; i++) { const v = s.view(u); k = JSON.stringify(v).length; }
  console.log(r, Math.round((performance.now() - t) / 5), "ms", Math.round(k / 1024), "KB");
}
const srv = server(s, { key: "load", devLogin: false }).listen(0);
const base = `http://localhost:${(srv.address() as AddressInfo).port}`;
const reads: number[] = [], writes: number[] = [];
let errors = 0, bytes = 0, most = 0;
const end = Date.now() + SEC * 1000;
const next = (u: User, i: number): Action | null => {
  if (u.role === "companion") { const p = pick(s.world.people.filter((x) => x.comp === u.comp), i * 7); return i % 3 ? { t: "talk", pid: p.id, note: "שיחה במבחן עומס", barriers: [], fixes: [], consent: "voice" } : { t: "noanswer", pid: p.id }; }
  if (u.role === "provider") { const x = pick(s.world.services.filter((y) => y.provider === u.prov && y.days.length), i); return x ? { t: "roll", svc: x.id, came: s.world.people.flatMap((p) => p.enr.filter((e) => e.svc === x.id).map((e) => e.id)).slice(0, 15) } : null; }
  if (u.role === "citizen") return { t: "callback", pid: u.pid! };
  if (u.role === "ops" && !u.hq) return { t: "nag", key: `k${i}`, who: "מפעיל 1", text: "תזכורת" };
  return null;
};
// כל מסך פתוח מאזין לשינויים ומתרענן כמו הדפדפן: לכל היותר פעם בשנייה בערך, ורק כשמשהו נגע אליו
const stop = new AbortController();
const listen = async (u: User) => {
  const h = { cookie: `sal=${sign("load", u.id)}` };
  const r = await fetch(`${base}/api/stream`, { headers: h, signal: stop.signal });
  let soon = true;
  setTimeout(() => (soon = false), 500);
  for await (const _ of r.body as unknown as AsyncIterable<Uint8Array>) {
    if (soon) continue;
    soon = true;
    setTimeout(() => {
      if (stop.signal.aborted) return;
      soon = false;
      const t = performance.now();
      void fetch(`${base}/api/world`, { headers: h }).then(async (x) => { bytes += (await x.text()).length; reads.push(performance.now() - t); if (!x.ok) errors++; }).catch(() => {});
    }, 400 + Math.random() * 1000);
  }
};
for (const u of users) void listen(u).catch(() => {});
await Promise.all(users.map(async (u, k) => {
  const h = { cookie: `sal=${sign("load", u.id)}` };
  let seq = -1;
  await new Promise((r) => setTimeout(r, (k * 97) % 3000));
  for (let i = 0; Date.now() < end; i++) {
    const a = next(u, i + k);
    if (a && i % 2 === 1) {
      const t = performance.now();
      const r = await fetch(`${base}/api/actions`, { method: "POST", headers: h, body: JSON.stringify({ id: randomUUID(), a }) });
      writes.push(performance.now() - t);
      if (!r.ok) errors++;
      await r.text();
    }
    const t = performance.now();
    const r = await fetch(`${base}/api/world`, { headers: { ...h, "if-none-match": String(seq) } });
    const x = await r.text();
    reads.push(performance.now() - t);
    if (r.status !== 200 && r.status !== 304) errors++;
    bytes += x.length; most = Math.max(most, x.length);
    // כל אחד לוחץ פעם בכמה שניות
    await new Promise((q) => setTimeout(q, u.role === "citizen" ? 5000 : 2000 + ((k * 131 + i * 37) % 2000)));
  }
}));
stop.abort();
const p = (xs: number[], q: number) => Math.round(xs.sort((a, b) => a - b)[Math.floor(xs.length * q)] ?? 0);
const before = s.print();
const t1 = Date.now();
await s.load("events");
console.log(JSON.stringify({
  people: s.world.people.length, comps: COMPS, provs: PROVS, users: users.length, closedNbs: closed, events: s.seq, setupSec: Math.round(built / 1000), seconds: SEC,
  reads: reads.length, readP50: p(reads, 0.5), readP95: p(reads, 0.95), readMax: p(reads, 0.9999), writes: writes.length, writeP50: p(writes, 0.5), writeP95: p(writes, 0.95), writeMax: p(writes, 0.9999),
  errors, avgKB: Math.round(bytes / reads.length / 1024), maxKB: Math.round(most / 1024), rebuildSec: +((Date.now() - t1) / 1000).toFixed(1), sameAfterRebuild: before === s.print(), rssMB: Math.round(process.memoryUsage().rss / 1048576),
}, null, 1));
srv.closeAllConnections(); srv.close(); await db.end();
