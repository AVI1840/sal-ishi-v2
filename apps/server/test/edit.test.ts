// עדכון פרטים בשרת: שורד הפעלה מחדש, ולא נמצא ביומן.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { compNow } from "@sal-ishi/engine/core";
import { NOW, seed } from "../../../packages/engine/test/bypass";
import { users } from "../src/practice";
import { seedUsers, Service } from "../src/service";

const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL ?? "postgres://sal:sal@localhost:5432/sal_test", max: 4 });
const start = async () => { const s = new Service(db, { demo: true, seed, secret: "k" }); await s.start(); return s; };
const comp = users.find((u) => u.role === "companion")!;
const SECRET = ["0527654321", "הגפן 3", "נועה", "0541112233"];
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await db.query("drop schema public cascade; create schema public");
  await start();
  await seedUsers(db, users);
}, 60_000);
afterAll(async () => { await db.end(); vi.useRealTimers(); });

describe("עדכון פרטים, בשרת", () => {
  it("שורד הפעלה מחדש, לא ביומן, ונמחק עם מחיקת הזיהוי", async () => {
    const s = await start();
    const p = s.world.people.find((x) => compNow(s.world, x) === comp.comp)!;
    await s.act(comp, { t: "edit", pid: p.id, phone: "052-7654321", address: "רחוב הגפן 3", contact: { name: "נועה", rel: "בת", phone: "0541112233" } });
    const read = (x: Service) => x.world.people.find((y) => y.id === p.id)!;
    const want = { phone: "0527654321", address: "רחוב הגפן 3", contact: { name: "נועה", rel: "בת", phone: "0541112233" } };
    expect(read(s)).toMatchObject(want);

    const again = await start();
    expect(read(again)).toMatchObject(want);
    await again.load("events");
    expect(read(again)).toMatchObject(want);

    const stored = JSON.stringify([(await db.query("select action from events")).rows, (await db.query("select world from snapshots")).rows]);
    for (const x of SECRET) expect(stored).not.toContain(x);

    await again.forget(p.ext ?? `id:${p.id}`);
    for (const x of SECRET) expect(JSON.stringify(read(again))).not.toContain(x);
  }, 60_000);
});
