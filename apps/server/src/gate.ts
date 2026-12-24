// השער: כתובת אחת לכולם. הוא מזהה מי פונה, ומעביר את הבקשה לתהליך של הרשות שלו.
// ההרשאה נבדקת שוב בתהליך עצמו, ולכן טעות כאן לא פותחת תיק של רשות אחרת.
import http from "node:http";
import type pg from "pg";
import { authsOf, type User } from "@sal-ishi/engine/access";
import { check, external, type Oidc } from "./auth";
import { files, HEAD } from "./http";
import type { Part } from "./service";

export interface GateOptions {
  key: string;
  parts: (Part & { url: string })[];
  /** כתובת התהליך הארצי */
  nation: string;
  db: pg.Pool;
  oidc?: Oidc;
  web?: string;
  secure?: boolean;
}
export function gate(o: GateOptions) {
  // חיבור פנוי נסגר כאן לפני שהתהליך של הרשות סוגר אותו, כדי שבקשה לא תיפול באמצע
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1024, timeout: 30_000 });
  const all = o.parts.map((p) => p.auth);
  const known = new Map<string, { at: number; u: User | null }>();
  const who = async (q: http.IncomingMessage): Promise<User | null> => {
    const bearer = /^Bearer (.+)$/.exec(q.headers.authorization ?? "")?.[1];
    const id = bearer ? (o.oidc ? await external(o.oidc, bearer) : null) : check(o.key, /(?:^|; )sal=([^;]+)/.exec(q.headers.cookie ?? "")?.[1]);
    if (!id) return null;
    const old = known.get(id);
    if (old && Date.now() - old.at < 5000) return old.u;
    const r = (await o.db.query("select id, name, role, scope from public.users where id = $1 and active", [id])).rows[0];
    const u = r ? ({ id: r.id, name: r.name, role: r.role, ...r.scope } as User) : null;
    if (known.size > 20_000) known.clear();
    known.set(id, { at: Date.now(), u });
    return u;
  };
  const picked = (q: http.IncomingMessage, can: string[]) => {
    const c = decodeURIComponent(/(?:^|; )auth=([^;]+)/.exec(q.headers.cookie ?? "")?.[1] ?? "");
    return can.includes(c) ? c : can[0];
  };
  const pass = (url: string, q: http.IncomingMessage, r: http.ServerResponse, again = true) => {
    const up = http.request(new URL(q.url ?? "/", url), { method: q.method, headers: q.headers, agent }, (x) => { r.writeHead(x.statusCode ?? 502, x.headers); x.pipe(r); });
    up.on("error", () => {
      if (r.headersSent) return void r.destroy();
      // חיבור ישן שנסגר: קריאה אפשר לחזור עליה מיד. פעולה חוזרת מהמסך, עם אותו מזהה
      if (again && up.reusedSocket && q.method === "GET") return pass(url, q, r, false);
      r.writeHead(502, { ...HEAD, "content-type": "application/json" }); r.end('{"error":"down"}');
    });
    r.on("close", () => up.destroy());
    if (q.method === "GET") up.end(); else q.pipe(up);
  };
  const srv = http.createServer((q, r) => {
    const send = (code: number, x: unknown, h: Record<string, string> = {}) => { r.writeHead(code, { ...HEAD, "content-type": "application/json; charset=utf-8", ...h }); r.end(JSON.stringify(x)); };
    void (async () => {
      const path = new URL(q.url ?? "/", "http://x").pathname;
      if (path === "/healthz") {
        const xs = await Promise.all([{ auth: "ארצי", url: o.nation }, ...o.parts].map(async (p) => ({ auth: p.auth, ...(await fetch(`${p.url}/healthz`, { signal: AbortSignal.timeout(3000) }).then((x) => x.json() as Promise<{ ok: boolean }>).catch(() => ({ ok: false }))) })));
        return send(xs.every((x) => x.ok) ? 200 : 503, { ok: xs.every((x) => x.ok), parts: xs });
      }
      if (!path.startsWith("/api/")) return files(o.web, path, r, q);
      const u = await who(q);
      // כניסה בקישור אישי: הרשות כתובה בקישור, כי עוד אין משתמש
      if (!u && path.startsWith("/api/link/")) return pass(o.parts.find((p) => p.auth === new URL(q.url ?? "/", "http://x").searchParams.get("a"))?.url ?? o.nation, q, r);
      if (!u) return pass(o.nation, q, r);
      const can = authsOf(u, all);
      const cur = picked(q, can);
      if (path === "/api/auths") {
        if (q.method !== "POST") return send(200, u.role === "state" ? { all: [], cur: "" } : { all: can, cur: cur ?? "" });
        if (q.headers.origin && new URL(q.headers.origin).host !== q.headers.host) return send(403, { error: "origin" });
        const to = new URL(q.url ?? "/", "http://x").searchParams.get("to") ?? "";
        return can.includes(to) ? send(200, { cur: to }, { "set-cookie": `auth=${encodeURIComponent(to)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${o.secure ? "; Secure" : ""}` }) : send(403, { error: "auth" });
      }
      const part = o.parts.find((p) => p.auth === cur);
      // כניסה, יציאה ומי אני זהים בכל מקום. נתונים מצטברים וקובץ המחקר הם ארציים
      const wide = u.role === "state" || !part || /^\/api\/(login|sso|logout|me|dev-users)/.test(path) || (path === "/api/reports/research.csv" && !u.auth);
      pass(wide ? o.nation : part!.url, q, r);
    })().catch((e: unknown) => { console.error(JSON.stringify({ at: new Date().toISOString(), gate: String(e) })); if (!r.headersSent) send(500, { error: "gate" }); else r.end(); });
  });
  srv.keepAliveTimeout = 75_000;
  return srv;
}
