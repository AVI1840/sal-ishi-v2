import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { jwks } from "./auth";
import { server } from "./http";
import { webhook } from "./messages";
import { DEMO_USERS, seedUsers, Service } from "./service";

const E = process.env;
const need = (k: string) => E[k] ?? (console.error(`חסר משתנה סביבה: ${k}`), process.exit(1));
const demo = E.MODE === "demo";
const devLogin = E.DEV_LOGIN === "1";
if (!demo && devLogin) { console.error("כניסה מקומית אסורה בייצור"); process.exit(1); }
if (!demo && !E.OIDC_ISSUER) { console.error("בייצור חייב להיות ספק הזדהות: OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS"); process.exit(1); }

const db = new pg.Pool({ connectionString: need("DATABASE_URL"), max: 10 });
const s = new Service(db, { demo, secret: need("RESEARCH_KEY"), notes: demo ? E.NOTES_KEY : need("NOTES_KEY"), policy: E.POLICY_FILE ? JSON.parse(fs.readFileSync(E.POLICY_FILE, "utf8")) : undefined });
await s.start();
// בדיקת שחזור: בונה את תמונת המצב מהאירועים, מדפיס את טביעת האצבע שלה ויוצא
if (process.argv.includes("--verify")) { await s.load("events"); console.log(JSON.stringify({ seq: s.seq, print: s.print() })); await db.end(); process.exit(0); }
if (E.ADMIN_ID) await seedUsers(db, [{ id: E.ADMIN_ID, name: "מנהל משתמשים", role: "ops", admin: true }]);
if (demo) await seedUsers(db, DEMO_USERS);
await s.clock();
const srv = server(s, {
  key: need("SESSION_KEY"), devLogin, secure: !demo, web: path.resolve(E.WEB_DIR ?? "dist/live"),
  oidc: E.OIDC_ISSUER ? { issuer: E.OIDC_ISSUER, audience: need("OIDC_AUDIENCE"), keys: jwks(need("OIDC_JWKS")) } : undefined,
  flow: E.OIDC_AUTHORIZE ? { authorize: E.OIDC_AUTHORIZE, token: need("OIDC_TOKEN"), client: need("OIDC_AUDIENCE"), secret: E.OIDC_SECRET, back: need("OIDC_BACK") } : undefined,
});
srv.listen(Number(E.PORT ?? 8080), () => console.log(JSON.stringify({ up: Number(E.PORT ?? 8080), mode: demo ? "demo" : "production", seq: s.seq })));
// עותקים אחרים של השרת, ושעון היום
setInterval(() => void s.sync(), 1000).unref();
if (E.MESSAGES_URL) { const send = webhook(E.MESSAGES_URL, need("MESSAGES_KEY")); setInterval(() => void s.pump(send).catch((e) => console.error(String(e))), 10_000).unref(); }
setInterval(() => void s.clock().catch((e) => console.error(String(e))), 60_000).unref();
for (const x of ["SIGTERM", "SIGINT"] as const) process.on(x, () => { srv.close(() => void db.end().then(() => process.exit(0))); setTimeout(() => process.exit(0), 5000).unref(); });
