// 200 משתמשים מקובץ אחד, וכניסה של אזרח בקישור אישי ובקוד חד פעמי.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@sal-ishi/engine/access";
import { checkUsers } from "@sal-ishi/engine/userfile";
import { server } from "../src/http";
import { users as DEMO_USERS, world as seed } from "../src/practice";
import { seedUsers, Service } from "../src/service";

const URL_ = process.env.TEST_DATABASE_URL ?? "postgres://sal:sal@localhost:5432/sal_test";
const db = new pg.Pool({ connectionString: URL_, max: 8 });
const wipe = () => db.query("drop schema public cascade; create schema public");
const ADMIN: User = { id: "boss", name: "מנהלת משתמשים", role: "ops", admin: true };
let s: Service;
let srv: Server;
let bare: Server;
let base = "";
let noSms = "";
const sent: { phone: string | null; text: string }[] = [];
beforeAll(async () => {
  await wipe();
  s = new Service(db, { demo: true, seed, secret: "k" });
  await s.start();
  await seedUsers(db, [...DEMO_USERS, ADMIN]);
  srv = server(s, { key: "test-key", devLogin: true, sms: async (m) => { sent.push({ phone: m.phone, text: m.text }); } }).listen(0);
  bare = server(s, { key: "test-key", devLogin: true }).listen(0);
  base = `http://localhost:${(srv.address() as AddressInfo).port}`;
  noSms = `http://localhost:${(bare.address() as AddressInfo).port}`;
});
afterAll(async () => { srv.close(); bare.close(); await db.end(); });

const login = async (user: string) => (await fetch(`${base}/api/login`, { method: "POST", body: JSON.stringify({ user }) })).headers.get("set-cookie")!.split(";")[0]!;
const post = (path: string, body: unknown, cookie = "", at = base) => fetch(at + path, { method: "POST", headers: cookie ? { cookie } : {}, body: JSON.stringify(body) });
const get = (path: string, cookie: string) => fetch(base + path, { headers: { cookie } });

describe("משתמשים מקובץ", () => {
  it("200 נפתחים בפעם אחת, נרשמים ביומן, ונכנסים", async () => {
    const boss = await login("boss");
    const world = (await (await get("/api/world", boss)).json()).world;
    const comp = world.comps[0].name;
    const lines = Array.from({ length: 200 }, (_, i) => (i % 2 ? `u${i}@example.org,משתמש ${i},מלווה,${comp},,,` : `u${i}@example.org,משתמש ${i},מפעיל,,${world.ops.prov[0].name},,`));
    const r = checkUsers(world, ["מזהה,שם,תפקיד,מלווה,מפעיל,שכונות,הרשאות", ...lines].join("\n"), [], "boss");
    const rows = r.lines.map((l) => l.row!);
    expect(rows).toHaveLength(200);
    const res = await post("/api/users/batch", { rows }, boss);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: 200 });
    expect(Number((await db.query("select count(*) n from public.users where id like 'u%@example.org'")).rows[0].n)).toBe(200);
    expect(Number((await db.query("select count(*) n from public.user_log where actor = 'boss'")).rows[0].n)).toBe(200);
    const one = await login("u1@example.org");
    expect((await get("/api/me", one)).status).toBe(200);
  });
  it("שורה אחת פסולה מבטלת את הכול, ומי שאינו מנהל לא פותח", async () => {
    const boss = await login("boss");
    const ok = { id: "new@example.org", name: "חדשה", role: "state", scope: {}, active: true };
    expect((await post("/api/users/batch", { rows: [ok, { ...ok, id: "bad", role: "companion" }] }, boss)).status).toBe(400);
    expect((await post("/api/users/batch", { rows: [ok, { ...ok, id: "boss" }] }, boss)).status).toBe(403);
    expect((await post("/api/users/batch", { rows: [ok, { ...ok, role: "citizen", scope: { pid: "pz-000" } }] }, boss)).status).toBe(400);
    expect((await db.query("select 1 from public.users where id = 'new@example.org'")).rowCount).toBe(0);
    expect((await post("/api/users/batch", { rows: [ok] }, await login("ronit"))).status).toBe(403);
  });
});

describe("קישור אישי לאזרח", () => {
  const mine = () => s.world.people.find((p) => s.world.comps.find((c) => c.id === p.comp)?.id === DEMO_USERS.find((u) => u.id === "ronit")!.comp && /\d{7}/.test((p.phone ?? "").replace(/\D/g, "")))!;
  const code = () => /\d{6}/.exec(sent.at(-1)!.text)![0];
  const invite = async (pid: string) => {
    const r = await post("/api/invite", { pid }, await login("ronit"));
    expect(r.status).toBe(200);
    const { path } = (await r.json()) as { path: string };
    return new URL(path, base).searchParams.get("p")!;
  };

  it("קישור לבדו לא מכניס: צריך גם את הקוד שנשלח לטלפון הרשום", async () => {
    const p = mine();
    const token = await invite(p.id);
    expect(token.length).toBeGreaterThan(20);
    const asked = await post("/api/link/code", { token });
    expect(asked.status).toBe(200);
    expect(await asked.json()).toEqual({ hint: p.phone!.replace(/\D/g, "").slice(-2) });
    expect(sent.at(-1)!.phone).toBe(p.phone);
    expect(sent.at(-1)!.text).not.toContain(p.first);
    const wrong = code() === "000000" ? "111111" : "000000";
    expect((await post("/api/link/enter", { token, code: wrong })).status).toBe(401);
    const inside = await post("/api/link/enter", { token, code: code() });
    expect(inside.status).toBe(200);
    const cookie = inside.headers.get("set-cookie")!.split(";")[0]!;
    expect(await (await get("/api/me", cookie)).json()).toMatchObject({ role: "citizen", pid: p.id });
    const w = (await (await get("/api/world", cookie)).json()).world;
    expect(w.people.map((x: { id: string }) => x.id)).toEqual([p.id]);
    // אותו קוד לא מכניס פעמיים
    expect((await post("/api/link/enter", { token, code: code() })).status).toBe(401);
    // הסוד לא נשמר כמו שהוא
    const kept = JSON.stringify((await db.query("select * from public.links")).rows) + JSON.stringify((await db.query("select * from public.user_log")).rows);
    expect(kept).not.toContain(token);
  });
  it("קוד נוסף רק אחרי דקה, חמישה ניסיונות שגויים מבטלים אותו, והוא פג אחרי עשר דקות", async () => {
    const p = mine();
    const token = await invite(p.id);
    expect((await post("/api/link/code", { token })).status).toBe(200);
    const first = code();
    expect((await post("/api/link/code", { token })).status).toBe(429);
    for (let i = 0; i < 5; i++) await post("/api/link/enter", { token, code: first === "000000" ? "111111" : "000000" });
    expect((await post("/api/link/enter", { token, code: first })).status).toBe(401);
    await db.query("update public.links set sent_at = now() - interval '2 minutes'");
    expect((await post("/api/link/code", { token })).status).toBe(200);
    await db.query("update public.links set code_until = now() - interval '1 second'");
    expect((await post("/api/link/enter", { token, code: code() })).status).toBe(401);
    for (let i = 0; i < 3; i++) { await db.query("update public.links set sent_at = now() - interval '2 minutes'"); await post("/api/link/code", { token }); }
    await db.query("update public.links set sent_at = now() - interval '2 minutes'");
    expect((await post("/api/link/code", { token })).status).toBe(429);
  });
  it("ביטול סוגר מיד, קישור חדש מבטל את הישן, ואחרים לא נותנים קישור", async () => {
    const p = mine();
    const old = await invite(p.id);
    const token = await invite(p.id);
    expect((await post("/api/link/code", { token: old })).status).toBe(404);
    await post("/api/link/code", { token });
    const cookie = (await post("/api/link/enter", { token, code: code() })).headers.get("set-cookie")!.split(";")[0]!;
    expect((await post("/api/invite", { pid: p.id, off: true }, await login("ronit"))).status).toBe(200);
    expect((await post("/api/link/code", { token })).status).toBe(404);
    // מטמון המשתמשים בשרת קצר, ולכן הבדיקה היא מול מה ששמור
    expect((await db.query("select active from public.users where id = $1", [`cit:${p.id}`])).rows[0].active).toBe(false);
    expect((await get("/api/world", cookie)).status).toBe(401);
    expect((await post("/api/invite", { pid: p.id }, await login("u0@example.org"))).status).toBe(403);
    expect((await post("/api/invite", { pid: "nope" }, await login("ronit"))).status).toBe(403);
  });
  it("בלי ספק הודעות אין קישורים, ואדם בלי טלפון לא מקבל", async () => {
    const p = mine();
    const r = await post("/api/invite", { pid: p.id }, await login("ronit"), noSms);
    expect(r.status).toBe(422);
    const phone = p.phone;
    delete p.phone;
    expect((await post("/api/invite", { pid: p.id }, await login("ronit"))).status).toBe(422);
    p.phone = phone;
  });
});
