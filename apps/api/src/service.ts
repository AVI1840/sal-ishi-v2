// הלב של השרת: בודק הרשאה, רושם אירוע, ומעדכן את תמונת המצב. מותר להריץ כמה עותקים על אותו מסד.
import { createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import pg from "pg";
import { may, split, view, type User } from "../../live/src/engine/access";
import { apply, create, empty } from "../../live/src/engine/sim";
import { csv, REPORTS } from "../../live/src/engine/reports";
import type { Action, World } from "../../live/src/engine/types";
import { EPOCH, monthStart } from "../../live/src/engine/util";
import SQL from "../sql/001_init.sql";

pg.types.setTypeParser(20, Number);
const LOCK = 7201;
const SNAP = 500;
export const SYSTEM: User = { id: "system", name: "מערכת", role: "ops", hq: true };

/** היום לפי שעון ישראל, במספור של המערכת */
export function today(now = new Date()): number {
  const [d, m, y] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem" }).format(now).split("/").map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5);
}
export class Denied extends Error {}

export class Service {
  world!: World;
  seq = 0;
  private subs = new Set<(seq: number) => void>();
  private names = new Map<string, { first: string; last: string; phone: string }>();
  private busy: Promise<unknown> = Promise.resolve();
  constructor(readonly db: pg.Pool, readonly opt: { demo: boolean; secret: string }) {}

  async start() {
    await this.db.query("select pg_advisory_lock($1)", [LOCK + 1]).catch(() => {});
    await this.db.query(SQL);
    await this.db.query("insert into meta values ('start', $1) on conflict do nothing", [String(this.opt.demo ? 0 : today())]);
    await this.db.query("select pg_advisory_unlock($1)", [LOCK + 1]).catch(() => {});
    await this.load();
  }
  /** טעינה מתמונת המצב האחרונה, והשלמה מהאירועים */
  async load(from: "snapshot" | "events" = "snapshot") {
    const snap = from === "snapshot" ? (await this.db.query("select seq, world from snapshots order by seq desc limit 1")).rows[0] : undefined;
    const start = Number((await this.db.query("select value from meta where key = 'start'")).rows[0].value);
    this.world = snap ? (snap.world as World) : this.opt.demo ? create() : empty(start);
    this.seq = snap ? snap.seq : 0;
    await this.identify();
    await this.catchUp(this.db);
  }
  private async identify(db: pg.Pool | pg.PoolClient = this.db) {
    this.names = new Map((await db.query("select ext, first, last, phone from identities")).rows.map((r) => [r.ext, r]));
    for (const p of this.world.people) if (p.ext && !p.first) this.name(p);
  }
  private name(p: World["people"][number]) {
    const x = this.names.get(p.ext!);
    if (x) Object.assign(p, { first: x.first, last: x.last, phone: x.phone });
  }
  private run(a: Action) {
    apply(this.world, a);
    if (a.t === "import") for (const p of this.world.people) if (p.ext && !p.first) this.name(p);
    this.world.agg = undefined;
  }
  /** אירועים שנרשמו בעותק אחר של השרת */
  private async catchUp(db: pg.Pool | pg.PoolClient) {
    const { rows } = await db.query("select seq, action from events where seq > $1 order by seq", [this.seq]);
    if (rows.some((r) => r.action.t === "import")) await this.identify(db);
    for (const r of rows) {
      this.run(r.action);
      this.seq = r.seq;
    }
    if (rows.length) this.tell();
  }
  private tell() {
    this.subs.forEach((f) => f(this.seq));
  }
  onChange(f: (seq: number) => void) {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  sync() {
    return (this.busy = this.busy.then(() => this.catchUp(this.db)).catch(() => {}));
  }

  /** רישום פעולה. אותו id פעמיים נרשם פעם אחת, ולכן מותר לנסות שוב אחרי ניתוק */
  async act(u: User, a: Action, id: string = randomUUID()): Promise<number> {
    const job = this.busy.then(() => this.write(u, a, id));
    this.busy = job.catch(() => {});
    return job;
  }
  private async write(u: User, a: Action, id: string): Promise<number> {
    const c = await this.db.connect();
    let touched = false;
    try {
      await c.query("begin");
      await c.query("select pg_advisory_xact_lock($1)", [LOCK]);
      await this.catchUp(c);
      const old = (await c.query("select seq, actor from events where id = $1", [id])).rows[0];
      if (old) {
        await c.query("commit");
        if (old.actor !== u.id) throw new Denied("id in use");
        return old.seq;
      }
      const clock = a.t === "tick";
      if (clock ? u !== SYSTEM && !(this.opt.demo && u.hq) : !may(this.world, u, a)) throw new Denied(a.t);
      const { a: clean, ids } = split(a);
      for (const x of ids) {
        await c.query("insert into identities (ext, first, last, phone) values ($1,$2,$3,$4) on conflict (ext) do nothing", [x.ext, x.first, x.last, x.phone]);
        if (!this.names.has(x.ext)) this.names.set(x.ext, x);
      }
      const { rows } = await c.query("insert into events (id, actor, role, rules_version, action) values ($1,$2,$3,$4,$5) returning seq", [id, u.id, u.role, this.world.rules.version, JSON.stringify(clean)]);
      touched = true;
      this.run(clean);
      const seq = rows[0].seq as number;
      if (seq % SNAP === 0) await c.query("insert into snapshots values ($1, $2) on conflict do nothing", [seq, JSON.stringify(this.stripped())]);
      await c.query("commit");
      this.seq = seq;
      this.tell();
      return seq;
    } catch (e) {
      await c.query("rollback").catch(() => {});
      if (touched) await this.load();
      throw e;
    } finally {
      c.release();
    }
  }
  private stripped(): World {
    return { ...this.world, people: this.world.people.map((p) => (p.ext ? { ...p, first: "", last: "", phone: "" } : p)) };
  }
  /** שעון ייצור: כל יום שעבר נרשם כאירוע אחד */
  async clock(now = new Date()) {
    if (this.opt.demo) return;
    const k = today(now) - this.world.day;
    if (k > 0) await this.act(SYSTEM, { t: "tick", days: k }, dayId(today(now)));
  }
  view(u: User) {
    return view(this.world, u);
  }
  async seen(u: User, what: string) {
    await this.db.query("insert into reads (actor, what) values ($1, $2)", [u.id, what]);
  }
  /** דוחות: ניהול במטה מקבל הכול, חוקר מקבל רק מדידה, רכז רק את השכונות שלו */
  report(u: User, id: string, month: number): string | null {
    const r = REPORTS.find((x) => x.id === id);
    if (!r || (id === "research" ? !u.research : u.role !== "ops") || (["payments", "log"].includes(id) && !u.hq)) return null;
    const w = id === "research" || u.hq ? this.world : view(this.world, u);
    return csv(r.rows(w, { month: monthStart(month), anon: (x) => createHmac("sha256", this.opt.secret).update(x).digest("base64url").slice(0, 14) }));
  }
  async user(id: string): Promise<User | null> {
    const r = (await this.db.query("select id, name, role, scope from users where id = $1 and active", [id])).rows[0];
    return r ? { id: r.id, name: r.name, role: r.role, ...r.scope } : null;
  }
  /** מחיקת פרטי הזיהוי של אדם. האירועים נשארים, בלי דרך לדעת של מי הם */
  async forget(ext: string) {
    await this.db.query("delete from identities where ext = $1", [ext]);
    await this.db.query("delete from snapshots");
    await this.load("events");
  }
}
/** מזהה קבוע ליום, כדי ששני עותקים של השרת לא יקדמו את השעון פעמיים */
const dayId = (d: number) => `00000000-0000-4000-8000-${String(1e6 + d).padStart(12, "0")}`;
export const DEMO_USERS: (User & { scope?: never })[] = [
  { id: "ops", name: "ניהול ותפעול", role: "ops", hq: true, research: true },
  { id: "ops-pz", name: "רכזת פסגת זאב", role: "ops", nbs: ["pz"] },
  { id: "ronit", name: "רונית", role: "companion", comp: "pz-c0" },
  { id: "ilana", name: "אילנה", role: "companion", comp: "pz-c1" },
  { id: "studio", name: "סטודיו תנועה", role: "provider", prov: "סטודיו תנועה" },
  { id: "haim", name: "חיים", role: "citizen", pid: "pz-000" },
  { id: "state", name: "מטה התוכנית", role: "state" },
];
export async function seedUsers(db: pg.Pool, xs: User[]) {
  for (const { id, name, role, ...scope } of xs) await db.query("insert into users (id, name, role, scope) values ($1,$2,$3,$4) on conflict (id) do nothing", [id, name, role, JSON.stringify(scope)]);
}
export { fs };
