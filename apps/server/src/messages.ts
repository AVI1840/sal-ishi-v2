// הודעות יוצאות. נרשמות באותה עסקה עם הפעולה, ונשלחות בנפרד דרך ספק אחד שאפשר להחליף.
// ההודעה לא כוללת שם שירות, סיבה או מצב אישי. מספר הטלפון נשלף רק ברגע השליחה.
import { createHmac } from "node:crypto";
import type pg from "pg";
import type { Action, World } from "@sal-ishi/engine/types";
import { dm, monthName } from "@sal-ishi/engine/util";

export interface Out { kind: "person" | "provider"; to: string; text: string }
export type Sender = (m: { id: number; phone: string | null; to: string; text: string }) => Promise<void>;

export function outgoing(w: World, a: Action): Out[] {
  switch (a.t) {
    case "nag": return a.did ? [] : [{ kind: "provider", to: a.who, text: a.text }];
    case "approve": return [{ kind: "provider", to: a.prov, text: `התשלום של ${monthName(a.month)} אושר.` }];
    case "transfer": return a.ok ? [{ kind: "provider", to: a.prov, text: `התשלום של ${monthName(a.month)} הועבר. אסמכתה ${a.ref.trim()}.` }] : [];
    case "propose": return [{ kind: "person", to: a.pid, text: "יש לך הצעה חדשה בסל האישי. אפשר לראות ולענות באפליקציה, או לחכות לשיחה." }];
    case "talk": return a.consent === "app" && a.fixes.length ? [{ kind: "person", to: a.pid, text: "אחרי השיחה שלנו מחכה לך הצעה בסל האישי. אפשר לענות באפליקציה." }] : [];
    case "svcmove": return w.people.filter((p) => p.enr.some((e) => e.svc === a.id && e.status === "active")).map((p) => ({ kind: "person" as const, to: p.id, text: `יש שינוי באחת הפעילויות שלך מ-${dm(a.from)}. נתקשר אליך בקרוב.` }));
    case "svcset": return a.status === "closed" || a.status === "paused" ? w.people.filter((p) => p.enr.some((e) => e.svc === a.id && e.status === "active")).map((p) => ({ kind: "person" as const, to: p.id, text: "יש שינוי באחת הפעילויות שלך. נתקשר אליך בקרוב." })) : [];
  }
  return [];
}
/** ספק הודעות חיצוני דרך כתובת אחת. החתימה מאפשרת לו לוודא שהבקשה הגיעה מכאן */
export const webhook = (url: string, key: string): Sender => async (m) => {
  const body = JSON.stringify(m);
  const r = await fetch(url, { method: "POST", body, headers: { "content-type": "application/json", "idempotency-key": `sal-${m.id}`, "x-signature": createHmac("sha256", key).update(body).digest("hex") }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`http ${r.status}`);
};
/** ניסיון חוזר אחרי דקה, 5 דקות, חצי שעה ושעתיים. אחר כך ההודעה מסומנת ככישלון ומופיעה בניטור */
const WAIT = [1, 5, 30, 120];
export async function pump(db: pg.Pool, send: Sender, phone: (pid: string) => string | undefined, max = 50): Promise<number> {
  const c = await db.connect();
  let n = 0;
  try {
    for (; n < max; n++) {
      await c.query("begin");
      const m = (await c.query("select n, kind, target, text, tries from messages where status = 'new' and next_at <= now() order by n limit 1 for update skip locked")).rows[0];
      if (!m) { await c.query("commit"); break; }
      try {
        await send({ id: m.n, phone: m.kind === "person" ? (phone(m.target) ?? null) : null, to: m.target, text: m.text });
        await c.query("update messages set status = 'sent', tries = tries + 1, done_at = now(), error = null where n = $1", [m.n]);
      } catch (e) {
        const w = WAIT[m.tries];
        await c.query("update messages set status = $2, tries = tries + 1, error = $3, next_at = now() + $4 * interval '1 minute' where n = $1", [m.n, w === undefined ? "failed" : "new", String(e).slice(0, 200), w ?? 0]);
      }
      await c.query("commit");
    }
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return n;
}
