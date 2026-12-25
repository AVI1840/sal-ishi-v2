// התהליך הארצי: מחשב מדדים מצטברים מכל הרשויות, ורושם החלטות ארציות בכל רשות שהן נוגעות לה.
// הוא לא טוען שמות וטלפונים, ולא מגיש תיקים.
import { createHmac, randomUUID } from "node:crypto";
import { view, type User } from "@sal-ishi/engine/access";
import { nation } from "@sal-ishi/engine/nation";
import { csv, REPORTS } from "@sal-ishi/engine/reports";
import type { Action, World } from "@sal-ishi/engine/types";
import { monthStart } from "@sal-ishi/engine/util";
import { Denied, SYSTEM, type Service } from "./service";

export class Nation {
  private made: { seq: number; w: World } | null = null;
  private last: { at: number; seq: number; cost: number; w: World } | null = null;
  private synced = 0;
  private syncing: Promise<unknown> | null = null;
  constructor(readonly parts: Service[], readonly opt: { demo: boolean; secret: string }) {}
  get db() { return this.parts[0]!.db; }
  /** סכום המונים של הרשויות. עולה בכל פעם שמשהו קרה באחת מהן */
  get seq() { return this.parts.reduce((a, s) => a + s.seq, 0); }
  get world(): World {
    if (this.made?.seq !== this.seq) this.made = { seq: this.seq, w: nation(this.parts.map((s) => s.world)) };
    return this.made.w;
  }
  async start() {
    for (const s of this.parts) await s.start();
    await this.level();
  }
  /** רשות שהצטרפה מאוחר מקבלת את הכללים הארציים שבתוקף */
  async level() {
    const top = this.parts.reduce((a, b) => (b.world.rules.version > a.world.rules.version ? b : a)).world.rules;
    // ההיסטוריה של כל שכונה שלה. משווים רק את הערכים שבתוקף
    const now = ({ past: _, off, ...r }: World["rules"]) => ({ ...r, off: off ?? [] });
    const text = (r: World["rules"]) => JSON.stringify({ ...now(r), version: 0 });
    for (const s of this.parts) if (text(s.world.rules) !== text(top)) await s.act(SYSTEM, { t: "rules", rules: now(top), label: "הכללים הארציים שבתוקף" });
  }
  /** לכל היותר פעם בשנייה, לא משנה כמה מסכים פתוחים */
  async sync() {
    if (this.syncing) return this.syncing;
    if (Date.now() - this.synced < 1000) return;
    this.syncing = Promise.all(this.parts.map((s) => s.sync())).finally(() => { this.synced = Date.now(); this.syncing = null; });
    return this.syncing;
  }
  view(u: User): World {
    if (u.role !== "state") throw new Denied("nation");
    // החישוב הארצי נשמר לפחות חמש שניות, ויותר אם הוא יקר. כל אנשי המטה רואים אותו דבר
    const x = this.last;
    if (x && (x.seq === this.seq || Date.now() - x.at < Math.max(5000, x.cost * 5))) return x.w;
    const t = performance.now();
    const w = view(this.world, u);
    this.last = { at: Date.now(), seq: this.seq, cost: performance.now() - t, w };
    return w;
  }
  async actSay(u: User, a: Action, id: string = randomUUID()): Promise<{ seq: number; say: string }> {
    return { seq: await this.act(u, a, id), say: "נשמר" };
  }
  /** החלטה על שכונה נרשמת ברשות שלה. כלל ארצי נרשם בכל הרשויות, עם אותו מזהה, ולכן ניסיון חוזר משלים רק מה שחסר */
  async act(u: User, a: Action, id: string = randomUUID()): Promise<number> {
    if (u.role !== "state" || (a.t !== "decide" && a.t !== "rules")) throw new Denied(a.t);
    const nb = a.t === "decide" ? a.key.split("|")[1] : "";
    const to = nb ? this.parts.filter((s) => s.world.nbs.some((n) => n.id === nb)) : this.parts;
    if (!to.length) throw new Denied(a.t);
    for (const s of to) await s.act(u, a, id);
    this.last = null;
    return this.seq;
  }
  report(u: User, id: string, month: number): string | null {
    const r = REPORTS.find((x) => x.id === id);
    if (!r || id !== "research" || !u.research) return null;
    return csv(r.rows(this.world, { month: monthStart(month), anon: (x) => createHmac("sha256", this.opt.secret).update(x).digest("base64url").slice(0, 14) }));
  }
  onChange(f: (seq: number) => void) {
    const off = this.parts.map((s) => s.onChange(() => f(this.seq)));
    return () => off.forEach((x) => x());
  }
  /** כל רשות יודעת שהמטה הסתכל על הנתונים המצטברים שלה */
  async seen(u: User, what: string) {
    await Promise.all(this.parts.map((s) => s.seen(u, what)));
  }
  user(id: string) { return this.parts[0]!.user(id); }
  users(): Promise<never> { return Promise.reject(new Denied("users")); }
  setUser(): Promise<never> { return Promise.reject(new Denied("users")); }
  async health() {
    return { ok: true, seq: this.seq, day: this.world.day, parts: this.parts.length };
  }
}
