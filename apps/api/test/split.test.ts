import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "../../live/src/engine/access";
import type { Action, Intake, World } from "../../live/src/engine/types";
import { sign } from "../src/auth";
import { gate } from "../src/gate";
import { server } from "../src/http";
import { Nation } from "../src/nation";
import { pool, seedUsers, Service, type Part } from "../src/service";

const URL_ = process.env.TEST_DATABASE_URL ?? "postgres://sal:sal@localhost:5432/sal_test";
const KEY = "test-key";
const PARTS: Part[] = [{ auth: "רשות א", schema: "part_a", n: 1 }, { auth: "רשות ב", schema: "part_b", n: 2 }];
const root = new pg.Pool({ connectionString: URL_, max: 4 });
const dbs = PARTS.map((p) => pool(URL_, p, 4));
const reads = PARTS.map((p) => pool(URL_, p, 2));
const [A, B] = PARTS.map((part, i) => new Service(dbs[i]!, { demo: false, secret: "k", part })) as [Service, Service];
const N = new Nation(PARTS.map((part, i) => new Service(reads[i]!, { demo: false, secret: "k", part, blind: true })), { demo: false, secret: "k" });
const hq: User = { id: "hq", name: "ניהול", role: "ops", hq: true };
const srvs: Server[] = [];
const at = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
let base = "", direct: string[] = [];
const call = (u: string, path: string, o: { auth?: string; post?: unknown; to?: string } = {}) =>
  fetch(`${o.to ?? base}${path}`, { method: o.post ? "POST" : "GET", headers: { cookie: `sal=${sign(KEY, u)}${o.auth ? `; auth=${encodeURIComponent(o.auth)}` : ""}` }, ...(o.post ? { body: JSON.stringify(o.post) } : {}) });
const world = async (u: string, auth?: string) => ((await (await call(u, "/api/world", { auth })).json()) as { world: World }).world;
const person = (s: Service) => s.world.people[0]!.id;

beforeAll(async () => {
  await root.query("drop schema public cascade; create schema public; drop schema if exists part_a cascade; drop schema if exists part_b cascade");
  for (const [k, s] of [A, B].entries()) {
    await s.start();
    // הרשות שנשלחה בפעולה לא קובעת. קובעת הרשות שבה רצים
    await s.act(hq, { t: "nbadd", name: `שכונה ${k}`, n: 6, opens: s.world.day + 30, lang: "עברית", auth: "רשות אחרת" });
    const nb = s.world.nbs[0]!.id;
    await s.act(hq, { t: "compadd", nb, name: `מלווה ${k}` });
    const rows: Intake[] = Array.from({ length: 6 }, (_, i) => ({ ext: `X${k}${i}`, first: "דוגמה", last: `סודי${k}`, g: "f", age: 80, level: 1, lang: "עברית", phone: "0500000000", alone: true, mobility: "walk" }));
    await s.act(hq, { t: "import", nb, file: "x", rows, bad: 0 });
    await s.act(hq, { t: "assign", moves: s.world.people.map((p) => [p.id, s.world.comps[0]!.id]) });
  }
  await seedUsers(root, [
    { id: "ca", name: "מלווה א", role: "companion", comp: A.world.comps[0]!.id, auth: "רשות א" }, { id: "cb", name: "מלווה ב", role: "companion", comp: B.world.comps[0]!.id, auth: "רשות ב" },
    { id: "lost", name: "בלי שיוך", role: "companion", comp: A.world.comps[0]!.id }, { ...hq, admin: true }, { id: "state", name: "מטה", role: "state" },
    { id: "la", name: "מנהל רשות א", role: "ops", hq: true, admin: true, auth: "רשות א" }, { id: "res", name: "חוקר", role: "ops", research: true },
  ]);
  await N.start();
  const o = { key: KEY, devLogin: false };
  const [a, b, n] = [server(A, o).listen(0), server(B, o).listen(0), server(N, o).listen(0)];
  direct = [at(a), at(b)];
  const g = gate({ key: KEY, db: root, nation: at(n), parts: PARTS.map((p, i) => ({ ...p, url: direct[i]! })) }).listen(0);
  srvs.push(a, b, n, g);
  base = at(g);
});
afterAll(async () => { for (const s of srvs) { s.closeAllConnections(); s.close(); } await Promise.all([root, ...dbs, ...reads].map((d) => d.end())); });

describe("כל רשות לבד", () => {
  it("לכל רשות יומן, זהויות ומזהים משלה", async () => {
    const ids = (s: Service) => [...s.world.nbs, ...s.world.people, ...s.world.comps].map((x) => x.id);
    expect(ids(A).filter((x) => ids(B).includes(x))).toEqual([]);
    expect(A.world.nbs[0]!.auth).toBe("רשות א");
    const names = (await root.query("select last from part_a.identities")).rows.map((r) => r.last);
    expect(names).toHaveLength(6);
    expect(new Set(names)).toEqual(new Set(["סודי0"]));
  });
  it("מלווה מגיעה תמיד לרשות שלה, גם אם ביקשה אחרת", async () => {
    const w = await world("ca", "רשות ב");
    expect(w.people).toHaveLength(6);
    expect(w.people.every((p) => p.nb === A.world.nbs[0]!.id)).toBe(true);
    const a: Action = { t: "noanswer", pid: person(B) };
    expect((await call("ca", "/api/actions", { auth: "רשות ב", post: { a } })).status).toBe(403);
  });
  it("גם בפנייה ישירה לתהליך של רשות אחרת אין כניסה", async () => {
    expect((await call("ca", "/api/world", { to: direct[1] })).status).toBe(401);
    expect((await call("ca", "/api/world", { to: direct[0] })).status).toBe(200);
  });
  it("עובד בלי שיוך לרשות לא מקבל נתונים", async () => {
    expect((await call("lost", "/api/world")).status).toBe(403);
    expect((await call("lost", "/api/world", { to: direct[0] })).status).toBe(401);
  });
  it("תפקיד ארצי בוחר רשות ורואה רק אותה", async () => {
    expect(await (await call("hq", "/api/auths")).json()).toEqual({ all: ["רשות א", "רשות ב"], cur: "רשות א" });
    const r = await call("hq", `/api/auths?to=${encodeURIComponent("רשות ב")}`, { post: {} });
    expect(r.headers.get("set-cookie")).toContain("HttpOnly");
    expect((await world("hq", "רשות ב")).nbs.map((n) => n.name)).toEqual(["שכונה 1"]);
    expect((await call("ca", `/api/auths?to=${encodeURIComponent("רשות ב")}`, { post: {} })).status).toBe(403);
  });
});

describe("ניהול משתמשים", () => {
  const save = (by: string, x: object, auth?: string) => call(by, "/api/users", { auth, post: { active: true, name: "חדש", role: "ops", scope: {}, ...x } });
  it("מנהל של רשות לא נותן הרשאה ארצית ולא נוגע ברשות אחרת", async () => {
    expect((await save("la", { id: "new1", scope: { hq: true, auth: ["רשות א", "רשות ב"] } })).status).toBe(200);
    expect((await root.query("select scope from users where id = 'new1'")).rows[0].scope.auth).toBe("רשות א");
    expect((await save("la", { id: "cb", role: "state" })).status).toBe(403);
    expect((await save("la", { id: "state", role: "state" })).status).toBe(403);
    const xs = (await (await call("la", "/api/users")).json()) as { id: string }[];
    expect(xs.map((x) => x.id)).not.toContain("cb");
  });
  it("עובד מקומי שנפתח בידי מנהל ארצי משויך לרשות שנבחרה", async () => {
    await save("hq", { id: "new2", role: "companion", scope: { comp: B.world.comps[0]!.id } }, "רשות ב");
    expect((await world("new2")).people).toHaveLength(6);
  });
});

describe("הרמה הארצית", () => {
  it("המטה רואה את שתי הרשויות, בלי אנשים ובלי שמות", async () => {
    await N.sync();
    const w = await world("state");
    expect(w.people).toEqual([]);
    expect(N.world.people).toHaveLength(12);
    expect(JSON.stringify(N.world)).not.toContain("סודי");
    expect((await call("state", "/api/world", { to: direct[0] })).status).toBe(200);
  });
  it("כלל ארצי נכנס בכל הרשויות פעם אחת, גם בניסיון חוזר", async () => {
    const id = randomUUID();
    const a: Action = { t: "rules", rules: { caseload: 60 }, label: "תקן" };
    for (let i = 0; i < 2; i++) expect((await call("state", "/api/actions", { post: { id, a } })).status).toBe(200);
    await Promise.all([A.sync(), B.sync()]);
    expect([A, B].map((s) => [s.world.rules.caseload, s.world.rules.version])).toEqual([[60, A.world.rules.version], [60, A.world.rules.version]]);
    expect((await root.query("select count(*)::int n from part_b.events where id = $1", [id])).rows[0].n).toBe(1);
  });
  it("רשות שהצטרפה מאוחר מקבלת את הכללים שבתוקף", async () => {
    await A.act({ id: "state", name: "", role: "state" }, { t: "rules", rules: { caseload: 66 }, label: "" });
    await new Promise((r) => setTimeout(r, 1100));
    await N.sync();
    await N.level();
    await B.sync();
    expect(B.world.rules.caseload).toBe(66);
  });
  it("קובץ המחקר מכיל את כל הרשויות, בלי שמות", async () => {
    const r = await call("res", "/api/reports/research.csv");
    expect(r.status).toBe(200);
    expect(await r.text()).not.toContain("סודי");
    expect((await call("ca", "/api/reports/research.csv")).status).toBe(403);
  });
});

describe("תקלה", () => {
  it("רשות אחת נפלה, והאחרת ממשיכה לעבוד", async () => {
    srvs[1]!.closeAllConnections();
    await new Promise((r) => srvs[1]!.close(r));
    expect((await call("cb", "/api/world")).status).toBe(502);
    expect((await call("ca", "/api/world")).status).toBe(200);
    const h = await fetch(`${base}/healthz`);
    expect(h.status).toBe(503);
    expect(((await h.json()) as { parts: { auth: string; ok: boolean }[] }).parts.filter((p) => !p.ok).map((p) => p.auth)).toEqual(["רשות ב"]);
  });
  it("אי אפשר להחליף לרשות את המספר שלה אחרי שהתחילה לעבוד", async () => {
    await expect(new Service(dbs[0]!, { demo: false, secret: "k", part: { ...PARTS[0]!, n: 9 } }).start()).rejects.toThrow("הוקמה עם מספר 1");
  });
});
