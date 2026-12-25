import { fork, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import type { Server } from "node:http";
import path from "node:path";
import type pg from "pg";
import { jwks } from "./auth";
import { gate } from "./gate";
import { server } from "./http";
import { webhook } from "./messages";
import { Nation } from "./nation";
import { pool, seedUsers, Service, type Part } from "./service";

const E = process.env;
const need = (k: string) => E[k] ?? (console.error(`חסר משתנה סביבה: ${k}`), process.exit(1));
const demo = E.MODE === "demo";
const devLogin = E.DEV_LOGIN === "1";
if (!demo && devLogin) { console.error("כניסה מקומית אסורה בייצור"); process.exit(1); }
if (!demo && !E.OIDC_ISSUER) { console.error("בייצור חייב להיות ספק הזדהות: OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS"); process.exit(1); }

const policy = E.POLICY_FILE ? JSON.parse(fs.readFileSync(E.POLICY_FILE, "utf8")) : undefined;
// נתוני התרגול נטענים רק בהדגמה. בייצור הקובץ שלהם לא נפתח
const practice = demo ? await import("./practice") : undefined;
const opt = { demo, seed: practice?.world, secret: need("RESEARCH_KEY"), notes: demo ? E.NOTES_KEY : need("NOTES_KEY"), policy };
const web = path.resolve(E.WEB_DIR ?? "dist/sal-app");
const net = {
  key: need("SESSION_KEY"), devLogin, secure: !demo, web,
  oidc: E.OIDC_ISSUER ? { issuer: E.OIDC_ISSUER, audience: need("OIDC_AUDIENCE"), keys: jwks(need("OIDC_JWKS")) } : undefined,
  flow: E.OIDC_AUTHORIZE ? { authorize: E.OIDC_AUTHORIZE, token: need("OIDC_TOKEN"), client: need("OIDC_AUDIENCE"), secret: E.OIDC_SECRET, back: need("OIDC_BACK") } : undefined,
};
// קוד כניסה של אזרח יוצא דרך אותו ספק הודעות. בבדיקות, בלי ספק, הוא נכתב ליומן השרת
const sms = E.MESSAGES_URL ? webhook(E.MESSAGES_URL, need("MESSAGES_KEY")) : devLogin ? async (m: { phone: string | null; text: string }) => console.log(JSON.stringify({ sms: m.phone, text: m.text })) : undefined;
Object.assign(net, { sms, languages: E.LANGUAGES?.split(",").map((x) => x.trim()) });
const url = need("DATABASE_URL");
const port = Number(E.PORT ?? 8080);
/** חלוקה לפי רשויות: קובץ עם רשימת הרשויות. PART קובע איזה חלק התהליך הזה מריץ: all, gate, nation או שם הסכמה */
const parts: (Part & { url: string })[] = E.SHARDS ? (JSON.parse(fs.readFileSync(E.SHARDS, "utf8")) as Part[]).map((p, i) => ({ ...p, url: p.url ?? `http://127.0.0.1:${port + 2 + i}` })) : [];
const nationUrl = E.NATION_URL ?? `http://127.0.0.1:${port + 1}`;
const what = parts.length ? E.PART ?? "all" : "";
if (parts.length && demo) { console.error("נתוני ההדגמה הם של רשות אחת, ולכן אין חלוקה ב-MODE=demo"); process.exit(1); }
if (new Set(parts.map((p) => p.n)).size < parts.length || new Set(parts.map((p) => p.schema)).size < parts.length || new Set(parts.map((p) => p.auth)).size < parts.length) { console.error("לכל רשות צריכים להיות שם, סכמה ומספר משלה"); process.exit(1); }

const up = (srv: Server, x: object) => {
  srv.listen(port, () => console.log(JSON.stringify({ up: port, mode: demo ? "demo" : "production", ...x })));
  return srv;
};
const down = (srv: Server | null, dbs: pg.Pool[]) => {
  for (const x of ["SIGTERM", "SIGINT"] as const) process.on(x, () => { srv?.close(() => void Promise.all(dbs.map((d) => d.end())).then(() => process.exit(0))); setTimeout(() => process.exit(0), 5000).unref(); });
};
const bad = (e: unknown) => console.error(String(e));

// תהליך שהוקם בידי תהליך אחר לא נשאר לבד אחרי שהוא נסגר
if (process.connected) process.on("disconnect", () => process.kill(process.pid, "SIGTERM"));
if (what === "all") {
  // מחשב אחד: כל רשות בתהליך משלה. תהליך שנפל עולה שוב לבד, והאחרים ממשיכים לעבוד
  const run = (part: string, to: number) => {
    const p = fork(process.argv[1]!, [], { env: { ...E, PART: part, PORT: String(to) } });
    p.on("exit", () => { if (!ending) setTimeout(() => run(part, to), 1000); });
    kids.set(part, p);
  };
  let ending = false;
  const kids = new Map<string, ChildProcess>();
  for (const [i, p] of parts.entries()) run(p.schema, port + 2 + i);
  run("nation", port + 1);
  run("gate", port);
  for (const x of ["SIGTERM", "SIGINT"] as const) process.on(x, () => { ending = true; kids.forEach((p) => p.kill(x)); setTimeout(() => process.exit(0), 5500).unref(); });
} else if (what === "gate") {
  const db = pool(url);
  down(up(gate({ key: net.key, parts, nation: nationUrl, db, oidc: net.oidc, web, secure: !demo }), { part: "gate", auths: parts.length }), [db]);
} else if (what === "nation") {
  const dbs = parts.map((p) => pool(url, p, 2));
  const n = new Nation(parts.map((part, i) => new Service(dbs[i]!, { ...opt, part, blind: true })), opt);
  await n.start();
  down(up(server(n, net), { part: "nation", seq: n.seq }), dbs);
  setInterval(() => void n.sync()?.catch(bad), 1000).unref();
  setInterval(() => void n.level().catch(bad), 60_000).unref();
} else {
  const part = what ? parts.find((p) => p.schema === what) : undefined;
  if (what && !part) { console.error(`אין ברשימת הרשויות סכמה בשם ${what}`); process.exit(1); }
  // הרבה רשויות על מסד אחד: מעט חיבורים לכל אחת, כי כתיבה ממילא עוברת אחת אחרי השנייה
  const db = pool(url, part, Number(E.DB_POOL ?? (part ? 3 : 10)));
  const s = new Service(db, { ...opt, part });
  await s.start();
  // בדיקת שחזור: בונה את תמונת המצב מהאירועים, מדפיס את טביעת האצבע שלה ויוצא
  if (process.argv.includes("--verify")) { await s.load("events"); console.log(JSON.stringify({ seq: s.seq, print: s.print() })); await db.end(); process.exit(0); }
  if (E.ADMIN_ID) await seedUsers(db, [{ id: E.ADMIN_ID, name: "מנהל משתמשים", role: "ops", admin: true }]);
  if (practice) await seedUsers(db, practice.users);
  await s.clock();
  down(up(server(s, net), { seq: s.seq, ...(part ? { part: part.schema } : {}) }), [db]);
  // עותקים אחרים של השרת, ושעון היום
  setInterval(() => void s.sync(), 1000).unref();
  if (E.MESSAGES_URL) { const send = webhook(E.MESSAGES_URL, need("MESSAGES_KEY")); setInterval(() => void s.pump(send).catch(bad), 10_000).unref(); }
  setInterval(() => void s.clock().catch(bad), 60_000).unref();
}
