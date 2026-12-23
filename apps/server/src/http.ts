// שכבת הרשת. כל בקשה: מי זה, מה מותר לו, ומה נרשם.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";
import type { User } from "@sal-ishi/engine/access";
import type { Action } from "@sal-ishi/engine/types";
import { begin, check, external, finish, sign, type Flow, type Oidc } from "./auth";
import type { Nation } from "./nation";
import { Denied, type Service } from "./service";

export interface Options {
  key: string;
  /** כניסה מקומית בלי סיסמה, לבדיקות בלבד */
  devLogin: boolean;
  oidc?: Oidc;
  flow?: Flow;
  /** תיקיית המסכים הבנויים */
  web?: string;
  secure?: boolean;
}
const MAX = 2_000_000;
const TYPE: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
export const HEAD = {
  "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "same-origin", "cache-control": "no-store",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

export function server(s: Service | Nation, o: Options) {
  const hits = new Map<string, { n: number; at: number }>();
  /** עד 240 פעולות בדקה למשתמש. מספיק לעבודה, עוצר סקריפט */
  const calm = (id: string) => {
    const now = Date.now();
    const x = hits.get(id);
    if (!x || now - x.at > 60_000) { hits.set(id, { n: 1, at: now }); return true; }
    return ++x.n <= 240;
  };
  const who = async (q: http.IncomingMessage): Promise<User | null> => {
    const bearer = /^Bearer (.+)$/.exec(q.headers.authorization ?? "")?.[1];
    const id = bearer ? (o.oidc ? await external(o.oidc, bearer) : null) : check(o.key, /(?:^|; )sal=([^;]+)/.exec(q.headers.cookie ?? "")?.[1]);
    return id ? s.user(id) : null;
  };
  const body = (q: http.IncomingMessage) => new Promise<unknown>((ok, no) => {
    const xs: Buffer[] = [];
    let n = 0;
    q.on("data", (c: Buffer) => { n += c.length; if (n > MAX) { no(new RangeError("large")); q.destroy(); } else xs.push(c); });
    q.on("end", () => { try { ok(JSON.parse(Buffer.concat(xs).toString() || "{}")); } catch { no(new SyntaxError("json")); } });
    q.on("error", no);
  });
  const srv = http.createServer((q, r) => {
    const send = (code: number, x: unknown, h: Record<string, string> = {}) => reply(q, r, code, { ...HEAD, "content-type": "application/json; charset=utf-8", ...h }, JSON.stringify(x));
    void (async () => {
      const u = new URL(q.url ?? "/", "http://x");
      if (u.pathname === "/healthz") return send(200, await s.health());
      if (!u.pathname.startsWith("/api/")) return files(o.web, u.pathname, q, r);
      // בקשה שמשנה משהו חייבת להגיע מאותו אתר
      if (q.method === "POST" && !q.headers.authorization && q.headers.origin && new URL(q.headers.origin).host !== q.headers.host) return send(403, { error: "origin" });
      if (u.pathname === "/api/login" && q.method === "POST" && o.devLogin) {
        const { user } = (await body(q)) as { user?: string };
        const x = user ? await s.user(user) : null;
        return x ? send(200, x, { "set-cookie": `sal=${sign(o.key, x.id)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${o.secure ? "; Secure" : ""}` }) : send(401, { error: "user" });
      }
      if (u.pathname === "/api/login-ways") return send(200, { dev: o.devLogin, sso: !!(o.flow && o.oidc) });
      if (u.pathname === "/api/sso" && o.flow && o.oidc) {
        const x = begin(o.flow, o.key);
        r.writeHead(302, { ...HEAD, location: x.url, "set-cookie": `sso=${x.cookie}; HttpOnly; SameSite=Lax; Path=/api/sso; Max-Age=600${o.secure ? "; Secure" : ""}` });
        return void r.end();
      }
      if (u.pathname === "/api/sso/back" && o.flow && o.oidc) {
        const id = await finish(o.flow, o.oidc, o.key, /(?:^|; )sso=([^;]+)/.exec(q.headers.cookie ?? "")?.[1], u.searchParams).catch(() => null);
        const x = id ? await s.user(id) : null;
        const clear = `sso=; HttpOnly; SameSite=Lax; Path=/api/sso; Max-Age=0`;
        r.writeHead(302, { ...HEAD, location: x ? "/" : "/?in=no", "set-cookie": x ? [clear, `sal=${sign(o.key, x.id)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${o.secure ? "; Secure" : ""}`] : [clear] });
        return void r.end();
      }
      if (u.pathname === "/api/logout" && q.method === "POST") return send(200, {}, { "set-cookie": "sal=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
      if (u.pathname === "/api/dev-users" && o.devLogin) return send(200, (await s.db.query("select id, name, role from public.users where active order by role, id")).rows);
      const me = await who(q);
      if (!me) return send(401, { error: "login" });
      if (!calm(me.id)) return send(429, { error: "slow" });
      if (u.pathname === "/api/me") return send(200, me);
      if (u.pathname === "/api/auths") return send(200, { all: [], cur: "" });
      if (u.pathname === "/api/users") {
        if (q.method === "POST") { await s.setUser(me, (await body(q)) as Parameters<Service["setUser"]>[1]); return send(200, {}); }
        return send(200, await s.users(me));
      }
      if (u.pathname === "/api/world") {
        await s.sync();
        await s.seen(me, "world");
        return send(200, { seq: s.seq, demo: !!s.opt.demo, world: s.view(me) });
      }
      if (u.pathname === "/api/actions" && q.method === "POST") {
        const { id, a } = (await body(q)) as { id?: string; a?: Action };
        if (!a || typeof a.t !== "string" || (id && !/^[0-9a-f-]{36}$/.test(id))) return send(400, { error: "shape" });
        return send(200, { seq: await s.act(me, a, id) });
      }
      const rep = /^\/api\/reports\/([a-z]+)\.csv$/.exec(u.pathname);
      if (rep) {
        const t = s.report(me, rep[1]!, Number(u.searchParams.get("month") ?? s.world.day));
        if (t === null) return send(403, { error: "report" });
        await s.seen(me, `report ${rep[1]}`);
        return reply(q, r, 200, { ...HEAD, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${rep[1]}.csv"` }, t);
      }
      if (u.pathname === "/api/stream") {
        r.writeHead(200, { ...HEAD, "content-type": "text/event-stream", connection: "keep-alive" });
        r.write(`data: ${s.seq}\n\n`);
        const off = s.onChange((n) => r.write(`data: ${n}\n\n`), me);
        const beat = setInterval(() => r.write(":\n\n"), 25_000);
        q.on("close", () => { off(); clearInterval(beat); });
        return;
      }
      send(404, { error: "path" });
    })().catch((e: unknown) => {
      if (r.headersSent) return void r.end();
      if (e instanceof Denied) return void send(403, { error: "denied", why: e.why });
      if (e instanceof SyntaxError) return void send(400, { error: "json" });
      if (e instanceof RangeError) return void send(413, { error: "large" });
      console.error(JSON.stringify({ at: new Date().toISOString(), url: q.url?.split("?")[0], error: String(e) }));
      void send(500, { error: "server" });
    });
  });
  srv.keepAliveTimeout = 75_000;
  return srv;
}
/** הדחיסה שהדפדפן מקבל. brotli קטן יותר, ו-gzip קיים בכל מקום */
const packs = (q: http.IncomingMessage) => { const x = String(q.headers["accept-encoding"] ?? ""); return /\bbr\b/.test(x) ? "br" : /\bgzip\b/.test(x) ? "gzip" : undefined; };
const [br, gz] = [promisify(zlib.brotliCompress) as (b: Buffer, o: zlib.BrotliOptions) => Promise<Buffer>, promisify(zlib.gzip) as (b: Buffer) => Promise<Buffer>];
/** תשובה דחוסה. מתחת לקילו הדחיסה לא חוסכת דבר */
async function reply(q: http.IncomingMessage, r: http.ServerResponse, code: number, h: Record<string, string>, text: string) {
  const raw = Buffer.from(text);
  const how = raw.length > 1024 ? packs(q) : undefined;
  const out = how === "br" ? await br(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }) : how ? await gz(raw) : raw;
  r.writeHead(code, { ...h, vary: "accept-encoding", "content-length": String(out.length), ...(how ? { "content-encoding": how } : {}) });
  r.end(out);
}
/** קובצי המסכים נדחסים פעם אחת ונשמרים בזיכרון */
const packed = new Map<string, Promise<Buffer>>();
export async function files(root: string | undefined, p: string, q: http.IncomingMessage, r: http.ServerResponse) {
  const f = root && path.join(root, path.normalize(p === "/" ? "/index.html" : decodeURIComponent(p)));
  if (!root || !f || !f.startsWith(path.resolve(root)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404, HEAD); return void r.end(); }
  const how = /\.(html|js|css|svg|json)$/.test(f) ? packs(q) : undefined;
  const h = { ...HEAD, "content-type": TYPE[path.extname(f)] ?? "application/octet-stream", "cache-control": f.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", vary: "accept-encoding" };
  if (!how) { r.writeHead(200, h); return void fs.createReadStream(f).pipe(r); }
  const key = `${f}|${fs.statSync(f).mtimeMs}|${how}`;
  if (!packed.has(key)) packed.set(key, fs.promises.readFile(f).then((b) => (how === "br" ? br(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : gz(b))));
  const out = await packed.get(key)!;
  r.writeHead(200, { ...h, "content-encoding": how, "content-length": String(out.length) });
  r.end(out);
}
