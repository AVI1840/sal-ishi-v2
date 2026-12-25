// מצב שלישי: השרת, דרך HTTP מול Postgres.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { World } from "@sal-ishi/engine/types";
import { attempts, keep, NOW, seed, type Mode } from "../../../packages/engine/test/bypass";
import { SAID } from "../../../packages/engine/test/bypass.said";
import { server } from "../src/http";
import { users } from "../src/practice";
import { seedUsers, Service } from "../src/service";

const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgres://sal:sal@localhost:5432/sal_test", max: 8 });
let srv: Server;
let base = "";
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await db.query("drop schema public cascade; create schema public");
  const s = new Service(db, { demo: true, seed, secret: "k" });
  await s.start();
  await seedUsers(db, users);
  srv = server(s, { key: "test-key", devLogin: true }).listen(0);
  base = `http://localhost:${(srv.address() as AddressInfo).port}`;
}, 60_000);
afterAll(async () => { srv.close(); await db.end(); vi.useRealTimers(); });

const cookies = new Map<string, string>();
async function as(user: string) {
  if (!cookies.has(user)) {
    const r = await fetch(`${base}/api/login`, { method: "POST", body: JSON.stringify({ user }) });
    cookies.set(user, r.headers.get("set-cookie")!.split(";")[0]!);
  }
  return { cookie: cookies.get(user)! };
}
const http: Mode = {
  act: async (u, a) => {
    const r = await fetch(`${base}/api/actions`, { method: "POST", headers: await as(u), body: JSON.stringify({ a }) });
    const x = (await r.json()) as { say?: string };
    return { ok: r.status === 200, say: x.say ?? String(r.status) };
  },
  twice: async (u, a) => { await as(u); return Promise.all([http.act(u, a), http.act(u, a)]); },
  read: async () => ((await (await fetch(`${base}/api/world`, { headers: await as("ops") })).json()) as { world: World }).world,
  events: async () => (await db.query("select count(*)::int as n from events")).rows[0].n as number,
};

describe("ניסיונות עקיפה, בשרת", () => {
  it("כולם נחסמים, עם אותן תשובות, בלי שנרשם דבר", async () => {
    const xs = await attempts(http);
    keep("server", xs);
    expect(xs.map((x) => [x.n, x.say])).toEqual(SAID);
    expect(xs.map((x) => x.added)).toEqual(SAID.map(() => 0));
  }, 90_000);
});
