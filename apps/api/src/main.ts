import path from "node:path";
import pg from "pg";
import { jwks } from "./auth";
import { server } from "./http";
import { DEMO_USERS, seedUsers, Service } from "./service";

const E = process.env;
const need = (k: string) => E[k] ?? (console.error(`חסר משתנה סביבה: ${k}`), process.exit(1));
const demo = E.MODE === "demo";
const devLogin = E.DEV_LOGIN === "1";
if (!demo && devLogin) { console.error("כניסה מקומית אסורה בייצור"); process.exit(1); }
if (!demo && !E.OIDC_ISSUER) { console.error("בייצור חייב להיות ספק הזדהות: OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS"); process.exit(1); }

const db = new pg.Pool({ connectionString: need("DATABASE_URL"), max: 10 });
const s = new Service(db, { demo, secret: need("RESEARCH_KEY") });
await s.start();
if (demo) await seedUsers(db, DEMO_USERS);
await s.clock();
const srv = server(s, {
  key: need("SESSION_KEY"), devLogin, secure: !demo, web: path.resolve(E.WEB_DIR ?? "dist/live"),
  oidc: E.OIDC_ISSUER ? { issuer: E.OIDC_ISSUER, audience: need("OIDC_AUDIENCE"), keys: jwks(need("OIDC_JWKS")) } : undefined,
});
srv.listen(Number(E.PORT ?? 8080), () => console.log(JSON.stringify({ up: Number(E.PORT ?? 8080), mode: demo ? "demo" : "production", seq: s.seq })));
// עותקים אחרים של השרת, ושעון היום
setInterval(() => void s.sync(), 1000).unref();
setInterval(() => void s.clock().catch((e) => console.error(String(e))), 60_000).unref();
for (const x of ["SIGTERM", "SIGINT"] as const) process.on(x, () => { srv.close(() => void db.end().then(() => process.exit(0))); setTimeout(() => process.exit(0), 5000).unref(); });
