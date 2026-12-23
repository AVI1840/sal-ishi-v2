// מבחן עומס עם חלוקה לפי רשויות: מקים כל רשות בסכמה שלה, מעלה את השרת כמו בייצור (שער, תהליך ארצי ותהליך לכל רשות), ומפעיל את כל המשתמשים יחד.
// הרצה: npm run load -w @sal-ishi/api -- 16000 60 5    (אנשים, שניות, רשויות). דורש LOAD_DATABASE_URL. מוחק את המסד הזה.
import { fork } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { pool, seedUsers, Service, type Part } from "../src/service";
import { build, clicks, drive, staff } from "./crowd";

const [N, SEC, K] = [Number(process.argv[2] ?? 16000), Number(process.argv[3] ?? 60), Number(process.argv[4] ?? 5)];
const [NBS, PROVS, CITIZENS] = [Math.max(K, Number(process.env.NBS ?? 10)), Math.max(50, K * 10), Math.max(100, K * 10)];
const url = process.env.LOAD_DATABASE_URL!;
const root = new pg.Pool({ connectionString: url, max: 4 });
for (const r of (await root.query("select nspname from pg_namespace where nspname like 'part%'")).rows) await root.query(`drop schema ${r.nspname} cascade`);
await root.query("drop schema public cascade; create schema public");
const parts: Part[] = Array.from({ length: K }, (_, i) => ({ auth: `רשות ${i + 1}`, schema: `part${i + 1}`, n: i + 1 }));
const t0 = Date.now();
const made = await Promise.all(parts.map(async (part) => {
  const db = pool(url, part, 2);
  const s = new Service(db, { demo: false, secret: "load", notes: "load", part });
  await s.start();
  const closed = await build(s, { people: Math.ceil(N / K), nbs: Math.ceil(NBS / K), provs: Math.ceil(PROVS / K), tag: `${part.n}.`, auth: () => part.auth });
  const next = clicks(s);
  return { db, s, closed, users: staff(s, Math.ceil(CITIZENS / K), part.auth).map((u) => ({ u, next })) };
}));
const wide = [{ id: "u-hq", name: "ניהול ארצי", role: "ops" as const, hq: true }, { id: "u-state", name: "מטה", role: "state" as const }].map((u) => ({ u, next: () => null }));
const users = [...made.flatMap((m) => m.users), ...wide];
await seedUsers(root, users.map((x) => x.u));
const built = Date.now() - t0;
const people = made.reduce((a, m) => a + m.s.world.people.length, 0), events = made.reduce((a, m) => a + m.s.seq, 0);

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sal-")), "shards.json");
fs.writeFileSync(file, JSON.stringify(parts));
const PORT = 18080;
const child = fork(path.resolve(import.meta.dirname, "server.mjs"), [], { stdio: ["ignore", "pipe", "inherit", "ipc"], env: { ...process.env, SHARDS: file, PART: "all", PORT: String(PORT), DATABASE_URL: url, MODE: "", SESSION_KEY: "load", RESEARCH_KEY: "load", NOTES_KEY: "load", OIDC_ISSUER: "http://127.0.0.1:1", OIDC_AUDIENCE: "x", OIDC_JWKS: "http://127.0.0.1:1", POLICY_FILE: "" } });
const base = `http://127.0.0.1:${PORT}`;
const t1 = Date.now();
while (!(await fetch(`${base}/healthz`).then((r) => r.ok).catch(() => false))) { if (Date.now() - t1 > 300_000) throw new Error("השרת לא עלה"); await new Promise((r) => setTimeout(r, 500)); }
const bootSec = Math.round((Date.now() - t1) / 1000);
const out = await drive(base, "load", users, SEC);
// אחרי העומס: התמונה בכל רשות זהה לבנייה מחדש מהאירועים
let same = true;
for (const m of made) { await m.s.sync(); const a = m.s.print(); await m.s.load("events"); same &&= a === m.s.print(); }
const rss = (pid: number): number => { try { return fs.readFileSync(`/proc/${pid}/task/${pid}/children`, "utf8").trim().split(" ").filter(Boolean).reduce((a, x) => a + rss(Number(x)), Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0) / 1024); } catch { return 0; } };
console.log(JSON.stringify({ people, authorities: K, closedNbs: made.reduce((a, m) => a + m.closed, 0), events, setupSec: Math.round(built / 1000), bootSec, ...out, sameAfterRebuild: same, serverMB: Math.round(rss(child.pid!)), cpus: os.cpus().length }, null, 1));
child.kill("SIGTERM");
await Promise.all([root, ...made.map((m) => m.db)].map((d) => d.end()));
setTimeout(() => process.exit(0), 6000).unref();
