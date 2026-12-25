import { gzipSync } from "node:zlib";
// שכבת הרשת. כל בקשה: מי זה, מה מותר לו, ומה נרשם.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { User } from "@sal-ishi/engine/access";
import { languages } from "@sal-ishi/engine/languages";
import type { Action } from "@sal-ishi/engine/types";
import { begin, check, external, finish, sign, type Flow, type Oidc } from "./auth";
import { LinkError, Links } from "./links";
import type { Sender } from "./messages";
import type { Nation } from "./nation";
import { Denied, Refused, Service, staffNames } from "./service";

export interface Options {
  key: string;
  /** כניסה מקומית בלי סיסמה, לבדיקות בלבד */
  devLogin: boolean;
  oidc?: Oidc;
  flow?: Flow;
  /** תיקיית המסכים הבנויים */
  web?: string;
  secure?: boolean;
  /** ספק ההודעות, לקוד הכניסה של אזרח. בלעדיו אין קישורים אישיים */
  sms?: Sender;
  /** שפות שדובר שפת אם אישר, מעבר לעברית */
  languages?: string[];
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
  // קישורים אישיים שייכים לתהליך שמחזיק את האנשים, לא לתצוגה הארצית
  const links = s instanceof Service ? new Links(s, o.key, o.sms) : null;
  const cookie = (id: string) => `sal=${sign(o.key, id)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${o.secure ? "; Secure" : ""}`;
  const srv = http.createServer((q, r) => {
    const send = (code: number, x: unknown, h: Record<string, string> = {}) => {
      const body = Buffer.from(JSON.stringify(x));
      const zip = body.length > SMALL && accepts(q);
      r.writeHead(code, { ...HEAD, "content-type": "application/json; charset=utf-8", vary: "accept-encoding", ...(zip ? { "content-encoding": "gzip" } : {}), ...h });
      r.end(zip ? gzipSync(body, { level: 5 }) : body);
    };
    void (async () => {
      const u = new URL(q.url ?? "/", "http://x");
      if (u.pathname === "/healthz") return send(200, await s.health());
      if (!u.pathname.startsWith("/api/")) return files(o.web, u.pathname, r, q);
      // בקשה שמשנה משהו חייבת להגיע מאותו אתר
      if (q.method === "POST" && !q.headers.authorization && q.headers.origin && new URL(q.headers.origin).host !== q.headers.host) return send(403, { error: "origin" });
      if (u.pathname === "/api/login" && q.method === "POST" && o.devLogin) {
        const { user } = (await body(q)) as { user?: string };
        const x = user ? await s.user(user) : null;
        return x ? send(200, x, { "set-cookie": cookie(x.id) }) : send(401, { error: "user" });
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
      if (links && q.method === "POST" && (u.pathname === "/api/link/code" || u.pathname === "/api/link/enter")) {
        const x = (await body(q)) as { token?: string; code?: string };
        if (u.pathname === "/api/link/code") return send(200, await links.send(x.token));
        const who_ = await s.user(await links.enter(x.token, x.code));
        return who_ ? send(200, who_, { "set-cookie": cookie(who_.id) }) : send(401, { error: "user" });
      }
      const me = await who(q);
      if (!me) return send(401, { error: "login" });
      if (!calm(me.id)) return send(429, { error: "slow" });
      if (u.pathname === "/api/me") return send(200, me);
      if (u.pathname === "/api/auths") return send(200, { all: [], cur: "" });
      if (u.pathname === "/api/users/batch" && q.method === "POST" && s instanceof Service) {
        const { rows } = (await body(q)) as { rows?: Parameters<Service["setUsers"]>[1] };
        // אזרחים לא נפתחים מקובץ. הם מקבלים קישור אישי
        if (rows?.some((x) => x?.role === "citizen")) return send(400, { error: "citizen" });
        return send(200, { saved: await s.setUsers(me, rows ?? []) });
      }
      if (u.pathname === "/api/invite" && q.method === "POST" && links) {
        const x = (await body(q)) as { pid?: string; off?: boolean };
        return send(200, await links.invite(me, String(x.pid ?? ""), !!x.off));
      }
      if (u.pathname === "/api/users") {
        if (q.method === "POST") { await s.setUser(me, (await body(q)) as Parameters<Service["setUser"]>[1]); return send(200, {}); }
        return send(200, await s.users(me));
      }
      if (u.pathname === "/api/world") {
        await s.sync();
        await s.seen(me, "world");
        return send(200, { seq: s.seq, demo: s.opt.demo, langs: languages(s.opt.demo, o.languages), world: { ...s.view(me), staff: me.role === "ops" ? await staffNames(s.db) : undefined } });
      }
      if (u.pathname === "/api/actions" && q.method === "POST") {
        const { id, a } = (await body(q)) as { id?: string; a?: Action };
        if (!a || typeof a.t !== "string" || (id && !/^[0-9a-f-]{36}$/.test(id))) return send(400, { error: "shape", say: "הבקשה לא תקינה. לרענן ולנסות שוב" });
        return send(200, await s.actSay(me, a, id));
      }
      const rep = /^\/api\/reports\/([a-z]+)\.csv$/.exec(u.pathname);
      if (rep) {
        const t = s.report(me, rep[1]!, Number(u.searchParams.get("month") ?? s.world.day));
        if (t === null) return send(403, { error: "report" });
        await s.seen(me, `report ${rep[1]}`);
        r.writeHead(200, { ...HEAD, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${rep[1]}.csv"` });
        return void r.end(t);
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
      if (e instanceof Refused) return send({ shape: 400, denied: 403, rule: 422 }[e.why], { error: e.why, say: e.say });
      if (e instanceof LinkError) return send(e.code, { error: "link", say: e.say });
      if (e instanceof Denied) return send(403, { error: "denied" });
      if (e instanceof SyntaxError) return send(400, { error: "json" });
      if (e instanceof RangeError) return send(413, { error: "large" });
      console.error(JSON.stringify({ at: new Date().toISOString(), url: q.url?.split("?")[0], error: String(e) }));
      send(500, { error: "server" });
    });
  });
  srv.keepAliveTimeout = 75_000;
  return srv;
}
/** מתחת לגודל הזה דחיסה לא משתלמת */
const SMALL = 1024;
const TEXT = new Set([".html", ".js", ".css", ".svg", ".json"]);
const accepts = (q: http.IncomingMessage) => /\bgzip\b/.test(String(q.headers["accept-encoding"] ?? ""));
/** קובצי המסכים נדחסים פעם אחת ונשמרים בזיכרון */
const zipped = new Map<string, { at: number; body: Buffer }>();
export function files(root: string | undefined, p: string, r: http.ServerResponse, q?: http.IncomingMessage) {
  const f = root && path.join(root, path.normalize(p === "/" ? "/index.html" : decodeURIComponent(p)));
  if (!root || !f || !f.startsWith(path.resolve(root)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404, HEAD); return void r.end(); }
  const stat = fs.statSync(f);
  const zip = !!q && accepts(q) && TEXT.has(path.extname(f)) && stat.size > SMALL;
  r.writeHead(200, { ...HEAD, "content-type": TYPE[path.extname(f)] ?? "application/octet-stream", "cache-control": f.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", vary: "accept-encoding", ...(zip ? { "content-encoding": "gzip" } : {}) });
  if (!zip) return void fs.createReadStream(f).pipe(r);
  let x = zipped.get(f);
  if (!x || x.at !== stat.mtimeMs) zipped.set(f, (x = { at: stat.mtimeMs, body: gzipSync(fs.readFileSync(f)) }));
  r.end(x.body);
}
