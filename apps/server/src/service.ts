// הלב של השרת: בודק הרשאה, רושם אירוע, ומעדכן את תמונת המצב. מותר להריץ כמה עותקים על אותו מסד.
import { createHash, createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import pg from "pg";
import { authsOf, touches, view, wide, type User } from "@sal-ishi/engine/access";
import { named, redo, step, SYSTEM, type Book, type Who, type Why, keep, type Identity } from "@sal-ishi/engine/step";
import { empty } from "@sal-ishi/engine/world";
import { csv, REPORTS } from "@sal-ishi/engine/reports";
import type { Action, World } from "@sal-ishi/engine/types";
import { monthStart, today } from "@sal-ishi/engine/util";
import type { Policy } from "@sal-ishi/engine/types";
import { Crypt } from "./crypt";
import { outgoing, pump, type Sender } from "./messages";
import SQL from "../sql/001_init.sql";

pg.types.setTypeParser(20, Number);
const LOCK = 7201;
const SNAP = 500;
export { SYSTEM };

export { today };
export class Denied extends Error {}
/** פעולה שנדחתה: למה, ומה לומר למשתמש */
export class Refused extends Denied {
  constructor(public why: Why, public say: string) { super(say); }
}
/** רשות אחת מתוך כמה. לכל אחת סכמה משלה במסד, תהליך משלה וטווח מזהים משלה */
export interface Part {
  auth: string;
  schema: string;
  /** מספר קבוע לרשות, מ-1. לא משנים אותו אחרי שהרשות התחילה לעבוד */
  n: number;
  /** הכתובת הפנימית של התהליך שלה */
  url?: string;
}
export const pool = (url: string, part?: Part, max = 10) => {
  if (part && !/^[a-z][a-z0-9_]{0,40}$/.test(part.schema)) throw new Error(`schema: ${part.schema}`);
  return new pg.Pool({ connectionString: url, max, options: part ? `-c search_path=${part.schema},public` : undefined });
};

export class Service {
  world!: World;
  seq = 0;
  private subs = new Set<(seq: number, as: Action[]) => void>();
  private kept = new Map<string, { at: number; v: unknown }>();
  /** חישוב כבד ומשותף נשמר חמש שניות. פעולה של מפעיל מרעננת את התשלום שלו מיד */
  private memo = <T>(key: string, f: () => T): T => {
    const old = this.kept.get(key);
    if (old && Date.now() - old.at < 5000) return old.v as T;
    const v = f();
    this.kept.set(key, { at: Date.now(), v });
    return v;
  };
  private wide = new Map<string, { at: number; seq: number; w: World }>();
  private names = new Map<string, Identity>();
  private busy: Promise<unknown> = Promise.resolve();
  readonly crypt: Crypt;
  constructor(readonly db: pg.Pool, readonly opt: { demo: boolean; /** עולם ההתחלה של הדגמה. בייצור אין */ seed?: () => World; secret: string; notes?: string; policy?: Partial<Policy>; part?: Part; /** עותק לחישוב ארצי: בלי שמות */ blind?: boolean }) {
    this.crypt = new Crypt(opt.notes ?? opt.secret);
  }

  async start() {
    const c = await this.db.connect();
    try {
      await c.query("begin");
      await c.query("select pg_advisory_xact_lock($1)", [LOCK + 1]);
      if (this.opt.part) await c.query(`create schema if not exists ${this.opt.part.schema}`);
      await c.query(SQL);
      await c.query("insert into meta values ('start', $1) on conflict do nothing", [String(this.opt.demo ? 0 : today())]);
      if (this.opt.part) {
        await c.query("insert into meta values ('part', $1) on conflict do nothing", [String(this.opt.part.n)]);
        const n = Number((await c.query("select value from meta where key = 'part'")).rows[0].value);
        if (n !== this.opt.part.n) throw new Error(`הרשות ${this.opt.part.auth} הוקמה עם מספר ${n}, ולא ${this.opt.part.n}`);
      }
      await c.query("commit");
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
    await this.load();
    // ערכי מדיניות של הפיילוט נכנסים פעם אחת, כאירוע רגיל עם גרסה
    if (this.opt.policy) await this.act(SYSTEM, { t: "rules", rules: { policy: { ...this.world.rules.policy, ...this.opt.policy } }, label: "ערכי מדיניות לפתיחה" }, POLICY_ID);
  }
  /** טעינה מתמונת המצב האחרונה, והשלמה מהאירועים */
  async load(from: "snapshot" | "events" = "snapshot") {
    const snap = from === "snapshot" ? (await this.db.query("select seq, world from snapshots where world ? 'sealed' order by seq desc limit 1")).rows[0] : undefined;
    const start = Number((await this.db.query("select value from meta where key = 'start'")).rows[0].value);
    this.world = snap ? (JSON.parse(this.crypt.open(snap.world.sealed)) as World) : this.opt.seed ? this.opt.seed() : { ...empty(start), seq: (this.opt.part?.n ?? 0) * 1e9 };
    this.seq = snap ? snap.seq : 0;
    this.kept.clear();
    this.wide.clear();
    await this.identify();
    await this.catchUp(this.db);
  }
  private async identify(db: pg.Pool | pg.PoolClient = this.db) {
    if (this.opt.blind) return;
    const { rows } = await db.query("select ext, first, last, phone, address, contact from identities");
    this.names = new Map(rows.map((r) => [r.ext, { ext: r.ext, first: r.first, last: r.last, phone: r.phone, ...(r.address === null ? {} : { address: r.address }), ...(r.contact === null ? {} : { contact: JSON.parse(r.contact) }) } as Identity]));
    named(this.world, this.who);
  }
  private who: Who = (ext) => this.names.get(ext);
  /** אירועים שנרשמו בעותק אחר של השרת */
  private async catchUp(db: pg.Pool | pg.PoolClient) {
    const { rows } = await db.query("select seq, actor, engine, action from events where seq > $1 order by seq", [this.seq]);
    if (rows.some((r) => r.action.t === "import" || r.action.t === "edit")) await this.identify(db);
    for (const r of rows) {
      redo(this.world, { actor: r.actor, engine: r.engine, action: this.crypt.openAction(r.action) }, this.who);
      this.seq = r.seq;
    }
    if (rows.length) this.tell(rows.map((r) => r.action));
  }
  private tell(as: Action[]) {
    this.subs.forEach((f) => f(this.seq, as));
  }
  /** מודיע רק על שינוי שנוגע למה שהמשתמש רואה */
  onChange(f: (seq: number) => void, u?: User) {
    const g = (seq: number, as: Action[]) => { if (!u || as.length > 20 || as.some((a) => touches(this.world, u, a))) f(seq); };
    this.subs.add(g);
    return () => void this.subs.delete(g);
  }
  sync() {
    return (this.busy = this.busy.then(() => this.catchUp(this.db)).catch(() => {}));
  }

  /** רישום פעולה. אותו id פעמיים נרשם פעם אחת, ולכן מותר לנסות שוב אחרי ניתוק */
  async act(u: User, a: Action, id: string = randomUUID()): Promise<number> {
    return (await this.actSay(u, a, id)).seq;
  }
  /** כמו act, ועם המשפט שהמשתמש רואה */
  async actSay(u: User, a: Action, id: string = randomUUID()): Promise<{ seq: number; say: string; from?: number }> {
    // שכונה חדשה שייכת תמיד לרשות שבה היא הוקמה
    if (a.t === "nbadd" && this.opt.part) a = { ...a, auth: this.opt.part.auth };
    const job = this.busy.then(() => this.write(u, a, id));
    this.busy = job.catch(() => {});
    return job;
  }
  private async write(u: User, a: Action, id: string): Promise<{ seq: number; say: string; from?: number }> {
    const c = await this.db.connect();
    let touched = false;
    try {
      await c.query("begin");
      await c.query("select pg_advisory_xact_lock($1, hashtext(current_schema()))", [LOCK]);
      await this.catchUp(c);
      const old = (await c.query("select seq, actor from events where id = $1", [id])).rows[0];
      if (old) {
        await c.query("commit");
        if (old.actor !== u.id) throw new Denied("id in use");
        return { seq: old.seq, say: "נשמר" };
      }
      const clock = a.t === "tick";
      const out = outgoing(this.world, a);
      let seq = 0;
      const book: Book<Promise<void>> = {
        practice: this.opt.demo,
        samplesOnly: this.opt.demo,
        who: this.who,
        record: async (e, ids) => {
          // בקליטה הראשון קובע. בעדכון, מה שנשלח מחליף ומה שלא נשלח נשאר
          for (const x of ids) await c.query(
            `insert into identities as i (ext, first, last, phone, address, contact) values ($1, coalesce($2,''), coalesce($3,''), coalesce($4,''), $5, $6)
             on conflict (ext) do ${x.over ? "update set first = coalesce($2, i.first), last = coalesce($3, i.last), phone = coalesce($4, i.phone), address = coalesce($5, i.address), contact = coalesce($6, i.contact)" : "nothing"}`,
            [x.ext, x.first ?? null, x.last ?? null, x.phone ?? null, x.address ?? null, x.contact === undefined ? null : JSON.stringify(x.contact)]);
          keep(this.names, ids);
          const { rows } = await c.query("insert into events (id, actor, role, rules_version, engine, action) values ($1,$2,$3,$4,$5,$6) returning seq", [id, e.actor, e.role, e.rules, e.engine, JSON.stringify(this.crypt.sealAction(e.action))]);
          for (const m of out) await c.query("insert into messages (event, kind, target, text) values ($1,$2,$3,$4) on conflict do nothing", [id, m.kind, m.to, m.text]);
          seq = rows[0].seq as number;
          // מכאן הביצוע מתחיל: כישלון מחייב טעינה מחדש
          touched = true;
        },
      };
      const from = this.world.seq;
      const r = await step(this.world, u, a, book);
      if (!r.ok) throw new Refused(r.why, r.say);
      if (seq % SNAP === 0) await c.query("insert into snapshots values ($1, $2) on conflict do nothing", [seq, JSON.stringify({ sealed: this.crypt.seal(JSON.stringify(this.stripped())) })]);
      await c.query("commit");
      this.seq = seq;
      this.wide.delete(u.id);
      // שינוי בנוכחות או בחשבון משנה את מה שהמפעיל רואה, גם כשמי שביצע הוא לא הוא
      const money = ["report", "fix", "fixset", "approve", "transfer", "svcset", "svcmove"].includes(a.t);
      if (u.prov || clock || money) for (const k of this.kept.keys()) if (clock || (money ? k.startsWith("pay|") : k.startsWith(`pay|${u.prov}|`))) this.kept.delete(k);
      this.tell([r.entry.action]);
      return { seq, say: r.say, from };
    } catch (e) {
      await c.query("rollback").catch(() => {});
      if (touched) await this.load();
      throw e;
    } finally {
      c.release();
    }
  }
  private stripped(): World {
    return { ...this.world, people: this.world.people.map((p) => ({ ...p, ...(p.ext ? { first: "", last: "", phone: "" } : {}), address: undefined, contact: undefined })) };
  }
  /** שליחת ההודעות שמחכות. הטלפון נלקח ברגע השליחה, ולא נשמר ליד ההודעה */
  pump(send: Sender) {
    return pump(this.db, send, (pid) => this.world.people.find((p) => p.id === pid)?.phone);
  }
  /** טביעת אצבע של תמונת המצב. משמשת לבדוק ששחזור מגיבוי, או בנייה מחדש מהאירועים, נותנים אותו דבר */
  print(): string {
    return createHash("sha256").update(JSON.stringify(this.stripped())).digest("hex");
  }
  async health() {
    const m = (await this.db.query("select status, count(*)::int n, coalesce(extract(epoch from now() - min(at)), 0)::int old from messages where status <> 'sent' group by status")).rows as { status: string; n: number; old: number }[];
    const get = (k: string) => m.find((x) => x.status === k);
    return { ok: true, seq: this.seq, day: this.world.day, late: this.opt.demo ? 0 : today() - this.world.day, messages: { waiting: get("new")?.n ?? 0, oldest: get("new")?.old ?? 0, failed: get("failed")?.n ?? 0 } };
  }
  /** משתמשים והרשאות. מנהל לא יכול לשנות את עצמו, וכל שינוי נרשם */
  async users(u: User) {
    if (!u.admin) throw new Denied("users");
    const xs = (await this.db.query("select id, name, role, scope, active from public.users order by active desc, role, name")).rows as { scope: { auth?: string | string[] } }[];
    return u.auth ? xs.filter((x) => this.here(x.scope.auth)) : xs;
  }
  async setUser(u: User, x: UserRow) {
    await this.setUsers(u, [x]);
  }
  /** כמה משתמשים יחד, בעסקה אחת: או שכולם נשמרים, או שאף אחד */
  async setUsers(u: User, xs: UserRow[]): Promise<number> {
    if (!u.admin) throw new Denied("users");
    if (!Array.isArray(xs) || !xs.length || xs.length > MAX_USERS) throw new SyntaxError("user");
    const c = await this.db.connect();
    try {
      await c.query("begin");
      for (const x of xs) await this.put(c, u, x);
      await c.query("commit");
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
    return xs.length;
  }
  private async put(c: pg.PoolClient, u: User, x: UserRow) {
    if (x.id?.trim?.() === u.id) throw new Denied("users");
    if (typeof x.id !== "string" || typeof x.name !== "string" || !x.id.trim() || !x.name.trim() || !["citizen", "companion", "provider", "ops", "state"].includes(x.role) || typeof x.scope !== "object" || !x.scope) throw new SyntaxError("user");
    const scope = Object.fromEntries(Object.entries(x.scope).filter(([k]) => SCOPE.includes(k)));
    if ((x.role === "companion" && !scope.comp) || (x.role === "provider" && !scope.prov) || (x.role === "citizen" && !scope.pid)) throw new SyntaxError("scope");
    const part = this.opt.part?.auth;
    if (part) {
      // מנהל של רשות אחת לא נותן הרשאה ארצית, ולא נוגע במשתמש של רשות אחרת
      if (u.auth) {
        const old = (await c.query("select scope from public.users where id = $1", [x.id.trim()])).rows[0];
        if (old && !this.only(old.scope.auth)) throw new Denied("users");
        scope.auth = part;
      } else if (!scope.auth && !wide({ role: x.role as User["role"], ...scope })) scope.auth = part;
    }
    await c.query("insert into public.users (id, name, role, scope, active) values ($1,$2,$3,$4,$5) on conflict (id) do update set name = $2, role = $3, scope = $4, active = $5", [x.id.trim(), x.name.trim(), x.role, JSON.stringify(scope), !!x.active]);
    await c.query("insert into public.user_log (actor, target, change) values ($1,$2,$3)", [u.id, x.id.trim(), JSON.stringify({ role: x.role, scope, active: !!x.active })]);
  }
  /** שעון ייצור: כל יום שעבר נרשם כאירוע אחד */
  async clock(now = new Date()) {
    if (this.opt.demo) return;
    const k = today(now) - this.world.day;
    if (k > 0) await this.act(SYSTEM, { t: "tick", days: k }, dayId(today(now)));
  }
  view(u: User): World {
    // המבט הארצי מחושב מחדש לכל היותר פעם בחמש שניות, אלא אם המשתמש עצמו שינה משהו
    if (u.role !== "state" && !u.hq) return view(this.world, u, this.memo);
    const old = this.wide.get(u.id);
    if (old && (old.seq === this.seq || Date.now() - old.at < 5000)) return old.w;
    const w = view(this.world, u);
    this.wide.set(u.id, { at: Date.now(), seq: this.seq, w });
    return w;
  }
  async seen(u: User, what: string) {
    await this.db.query("insert into reads (actor, what) values ($1, $2)", [u.id, what]);
  }
  /** דוחות: ניהול במטה מקבל הכול, חוקר מקבל רק מדידה, רכז רק את השכונות שלו */
  report(u: User, id: string, month: number): string | null {
    const r = REPORTS.find((x) => x.id === id);
    if (!r || (id === "research" ? !u.research : u.role !== "ops") || (id === "log" && !u.hq) || (id === "payments" && !u.hq && !u.fin)) return null;
    if ((u.fin || u.prof || u.admin) && !u.hq && !u.nbs?.length && id !== "payments" && id !== "research") return null;
    const w = id === "research" || u.hq ? this.world : view(this.world, u);
    return csv(r.rows(w, { month: monthStart(month), anon: (x) => createHmac("sha256", this.opt.secret).update(x).digest("base64url").slice(0, 14) }));
  }
  async user(id: string): Promise<User | null> {
    const r = (await this.db.query("select id, name, role, scope from public.users where id = $1 and active", [id])).rows[0];
    const u: User | null = r ? { id: r.id, name: r.name, role: r.role, ...r.scope } : null;
    // גם אם בקשה הגיעה לתהליך הלא נכון, מי שלא שייך לרשות לא נכנס אליה
    return u && this.opt.part && !this.opt.blind && !authsOf(u, [this.opt.part.auth]).length ? null : u;
  }
  private here(a: string | string[] | undefined) { return [a].flat().includes(this.opt.part?.auth); }
  private only(a: string | string[] | undefined) { return !!a && [a].flat().every((x) => x === this.opt.part?.auth); }
  /** מחיקת פרטי הזיהוי של אדם. האירועים נשארים, בלי דרך לדעת של מי הם */
  async forget(ext: string) {
    await this.db.query("delete from identities where ext = $1", [ext]);
    await this.db.query("delete from snapshots");
    await this.load("events");
  }
}
const MAX_USERS = 2000;
interface UserRow { id: string; name: string; role: string; scope: Record<string, unknown>; active: boolean }
const SCOPE = ["auth", "comp", "prov", "pid", "nbs", "hq", "research", "fin", "prof", "admin"];
const POLICY_ID = "00000000-0000-4000-8000-000000000001";
/** מזהה קבוע ליום, כדי ששני עותקים של השרת לא יקדמו את השעון פעמיים */
const dayId = (d: number) => `00000000-0000-4000-8000-${String(1e6 + d).padStart(12, "0")}`;
/** שמות המשתמשים, כדי להציג מי דיווח ומי אישר. בלי אזרחים */
export async function staffNames(db: pg.Pool): Promise<Record<string, string>> {
  const { rows } = await db.query("select id, name from public.users where role <> 'citizen'");
  return Object.fromEntries((rows as { id: string; name: string }[]).map((x) => [x.id, x.name]));
}
export async function seedUsers(db: pg.Pool, xs: User[]) {
  for (const { id, name, role, ...scope } of xs) await db.query("insert into public.users (id, name, role, scope) values ($1,$2,$3,$4) on conflict (id) do nothing", [id, name, role, JSON.stringify(scope)]);
}
export { fs };
