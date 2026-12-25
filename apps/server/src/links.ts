// כניסה של אזרח: קישור אישי, וקוד חד פעמי לטלפון הרשום. קישור לבדו לא מכניס, וקוד לבדו לא מכניס.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { mayInvite, type User } from "@sal-ishi/engine/access";
import { full } from "@sal-ishi/engine/core";
import type { Sender } from "./messages";
import type { Service } from "./service";

export class LinkError extends Error {
  constructor(readonly code: number, readonly say: string) { super(say); }
}
const MINUTES = 10;
const TRIES = 5;
const DAILY = 5;
const hash = (x: string) => createHash("sha256").update(x).digest("base64url");
const digits = (p: string | undefined) => (p ?? "").replace(/\D/g, "");

export class Links {
  constructor(private s: Service, private key: string, private sms?: Sender) {}
  private codeHash(user: string, code: string) { return createHmac("sha256", this.key).update(`${user}|${code}`).digest("base64url"); }

  /** קישור חדש מבטל את הקודם. off סוגר את הגישה */
  async invite(u: User, pid: string, off = false): Promise<{ path?: string }> {
    await this.s.sync();
    if (!mayInvite(this.s.world, u, pid)) throw new LinkError(403, "אין הרשאה לתת קישור לאדם הזה");
    const id = `cit:${pid}`;
    const p = this.s.world.people.find((x) => x.id === pid)!;
    if (!off) {
      if (!this.sms) throw new LinkError(422, "לא הוגדר ספק הודעות, ולכן אי אפשר לשלוח קוד");
      if (digits(p.phone).length < 7) throw new LinkError(422, "אין טלפון תקין בתיק. קודם מעדכנים טלפון");
    }
    const auth = this.s.opt.part?.auth;
    const c = await this.s.db.connect();
    try {
      await c.query("begin");
      await c.query("insert into public.users (id, name, role, scope, active) values ($1,$2,'citizen',$3,$4) on conflict (id) do update set active = $4, name = $2, scope = $3",
        [id, full(p), JSON.stringify({ pid, ...(auth ? { auth } : {}) }), !off]);
      await c.query("delete from public.links where user_id = $1", [id]);
      const token = off ? "" : randomBytes(24).toString("base64url");
      if (token) await c.query("insert into public.links (user_id, token, made_by) values ($1,$2,$3)", [id, hash(token), u.id]);
      await c.query("insert into public.user_log (actor, target, change) values ($1,$2,$3)", [u.id, id, JSON.stringify({ link: off ? "closed" : "issued" })]);
      await c.query("commit");
      return token ? { path: `/?p=${token}${auth ? `&a=${encodeURIComponent(auth)}` : ""}` } : {};
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  }

  private async find(token: unknown) {
    if (typeof token !== "string" || !token || token.length > 100) return null;
    const r = (await this.s.db.query("select l.user_id, l.sent_at, l.sent_n, l.sent_day = current_date as today, u.scope from public.links l join public.users u on u.id = l.user_id where l.token = $1 and u.active", [hash(token)])).rows[0];
    return r as { user_id: string; sent_at: Date | null; sent_n: number; today: boolean | null; scope: { pid: string } } | undefined;
  }

  /** שולח קוד לטלפון שבתיק. התשובה מגלה רק את שתי הספרות האחרונות */
  async send(token: unknown): Promise<{ hint: string }> {
    const x = await this.find(token);
    if (!x) throw new LinkError(404, "הקישור לא פעיל. אפשר לבקש קישור חדש מהמלווה");
    await this.s.sync();
    const phone = this.s.world.people.find((p) => p.id === x.scope.pid)?.phone;
    if (!this.sms || !phone) throw new LinkError(503, "אי אפשר לשלוח קוד כרגע. אפשר להתקשר למלווה");
    // דקה בין קוד לקוד, וחמישה ביום. נבדק ונרשם בפעולה אחת, כדי ששתי בקשות יחד לא יעברו
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const ok = await this.s.db.query(
      `update public.links set code = $2, code_until = now() + $3 * interval '1 minute', tries = 0, sent_at = now(),
         sent_n = case when sent_day = current_date then sent_n + 1 else 1 end, sent_day = current_date
       where user_id = $1 and (sent_at is null or sent_at < now() - interval '1 minute') and (sent_day is distinct from current_date or sent_n < $4)`,
      [x.user_id, this.codeHash(x.user_id, code), MINUTES, DAILY]);
    if (!ok.rowCount) throw new LinkError(429, x.today && x.sent_n >= DAILY ? "נשלחו היום כל הקודים. אפשר לנסות מחר, או להתקשר למלווה" : "קוד כבר נשלח. אפשר לבקש שוב בעוד דקה");
    await this.sms({ id: Date.now(), phone, to: x.scope.pid, text: `קוד הכניסה לסל האישי: ${code}. תקף ל-${MINUTES} דקות.` });
    return { hint: digits(phone).slice(-2) };
  }

  /** מחזיר את המשתמש אם הקוד נכון. כל ניסיון נספר, והקוד נמחק אחרי שימוש */
  async enter(token: unknown, code: unknown): Promise<string> {
    const x = await this.find(token);
    if (!x) throw new LinkError(404, "הקישור לא פעיל. אפשר לבקש קישור חדש מהמלווה");
    const r = (await this.s.db.query("update public.links set tries = tries + 1 where user_id = $1 and code is not null and code_until > now() and tries < $2 returning code", [x.user_id, TRIES])).rows[0] as { code: string } | undefined;
    const a = Buffer.from(this.codeHash(x.user_id, String(code ?? "")));
    if (!r || a.length !== r.code.length || !timingSafeEqual(a, Buffer.from(r.code))) throw new LinkError(401, "הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש");
    await this.s.db.query("update public.links set code = null where user_id = $1", [x.user_id]);
    return x.user_id;
  }
}
