// שמונה ניסיונות לעקוף את הכללים. אותו קובץ רץ על המנוע, על גרסת הדפדפן ועל השרת.
import fs from "node:fs";
import path from "node:path";
import { happened, rosterOn, session } from "../src/attendance";
import { compNow } from "../src/core";
import { payments, type PayRow } from "../src/ops";
import type { Action, World } from "../src/types";
import { monthStart, wd } from "../src/util";
import { world } from "@sal-ishi/practice/today";

import { groups, legacy, NOW, STUDIO } from "./bypass.data";

export { NOW };
export interface Reply { ok: boolean; say: string }
export interface Mode {
  act(user: string, a: Action): Promise<Reply>;
  /** אותה פעולה משני מכשירים. בשרת נשלחות במקביל */
  twice(user: string, a: Action): Promise<Reply[]>;
  /** כל הנתונים, כמו שהמטה רואה */
  read(): Promise<World>;
  /** כמה אירועים נרשמו */
  events(): Promise<number>;
}
export interface Attempt { n: number; title: string; say: string; added: number }

/** נתוני התרגול, ועוד רשומה אחת שנקלטה לפני הכלל */
export const seed = (): World => legacy(world(NOW));

const account = (w: World, month: number, prov: string): PayRow => payments(w, month).find((r) => r.prov === prov)!;

/** בבניית דף ההוכחות נשמר מה שקרה בפועל בכל ניסיון */
export function keep(mode: string, xs: Attempt[]): void {
  if (process.env.PROOF_DIR) fs.writeFileSync(path.join(process.env.PROOF_DIR, `bypass-${mode}.json`), JSON.stringify(xs));
}

export async function attempts(m: Mode): Promise<Attempt[]> {
  const out: Attempt[] = [];
  const must = async (user: string, a: Action) => {
    const r = await m.act(user, a);
    if (!r.ok) throw new Error(`${user} ${a.t}: ${r.say}`);
  };
  const block = async (n: number, title: string, user: string, a: Action) => {
    const before = await m.events();
    const r = await m.act(user, a);
    if (r.ok) throw new Error(`ניסיון ${n} לא נחסם: ${title}`);
    out.push({ n, title, say: r.say, added: (await m.events()) - before });
  };

  let w = await m.read();
  const today = w.day;
  const nov = monthStart(monthStart(today) - 1);
  const { a, b } = groups(w);
  const roster = rosterOn(w, a.id, today);
  const all = roster.map((x) => x.e.id);
  const sick = roster.find((x) => compNow(w, x.p) === "pz-c0")!;
  const report = (came: string[], n = came.length): Action => ({ t: "report", svc: a.id, day: today, n, came, guests: 0 });

  await block(1, "יותר שמות מאנשים בחדר", "studio", report(all, all.length - 1));

  await must("ronit", { t: "hospital", pid: sick.p.id, on: true });
  await block(2, "דיווח על אדם מאושפז", "studio", report(all));

  const here = all.filter((id) => id !== sick.e.id);
  const before = await m.events();
  const both = await m.twice("studio", report(here));
  if (both.filter((r) => r.ok).length !== 1) throw new Error("ניסיון 3: צריך להתקבל דיווח אחד בדיוק");
  out.push({ n: 3, title: "אותו מפגש משני מכשירים", say: both.find((r) => !r.ok)!.say, added: (await m.events()) - before - 1 });

  w = await m.read();
  const shared = rosterOn(w, b.id, today).find((x) => x.e.id === "e-legacy")!;
  await block(4, "אותו אדם בשתי קבוצות חופפות", "ops-pz", { t: "report", svc: b.id, day: today, n: 1, came: [shared.e.id], guests: 0, why: "המפעיל מסר בטלפון" });

  // המטה משלים את המפגש החסר של נובמבר, ומנסה לאשר את אותו חשבון
  w = await m.read();
  const gap = w.services.filter((s) => s.provider === STUDIO).flatMap((s) => {
    for (let d = nov; d < monthStart(today); d++) if (happened(s, d) && !session(w, s.id, d) && rosterOn(w, s.id, d).length) return [{ s, d }];
    return [];
  })[0]!;
  const present = rosterOn(w, gap.s.id, gap.d).filter((x) => !x.e.att.some((y) => y[0] === gap.d)).slice(0, 3).map((x) => x.e.id);
  await must("ops", { t: "report", svc: gap.s.id, day: gap.d, n: present.length, came: present, guests: 0, why: "המפעיל מסר בטלפון" });
  w = await m.read();
  const due = account(w, nov, STUDIO).due;
  await block(6, "אותו משתמש מדווח ומאשר", "ops", { t: "approve", month: nov, prov: STUDIO, sum: due });
  await must("fin", { t: "approve", month: nov, prov: STUDIO, sum: due });

  // תיקון אחרי אישור: המפעיל נחסם, והרכזת מתקנת בלי לגעת בחשבון שאושר
  w = await m.read();
  const day = [...Array(30).keys()].map((k) => nov + k).find((d) => happened(a, d) && wd(d) === wd(today) && (session(w, a.id, d)?.came.length ?? 0) > 1)!;
  const r = session(w, a.id, day)!;
  const less: Action = { t: "fix", svc: a.id, day, rev: r.rev, n: r.came.length - 1, came: r.came.slice(1), guests: 0, why: "סומן בטעות" };
  await block(5, "המפעיל מתקן נוכחות אחרי אישור התשלום", "studio", less);
  await must("ops-pz", less);
  w = await m.read();
  const kept = account(w, nov, STUDIO);
  if (kept.due !== due || kept.paid?.sum !== due) throw new Error("ניסיון 5: החשבון שאושר השתנה");
  if (!(w.ops.adj ?? []).some((x) => x.prov === STUDIO && x.sum < 0)) throw new Error("ניסיון 5: לא נרשם זיכוי");

  await block(7, "העלאת מחיר בדיעבד", "ops", { t: "svcset", id: a.id, price: 999 } as unknown as Action);
  const open = payments(w, nov).find((x) => !x.paid && !x.gaps && !x.noDocs && x.prov !== STUDIO && x.lines.some((l) => l.days.some((d) => d.day > nov + 14 && d.sum > 0)))!;
  await block(7, "אישור בסכום גבוה מהנוכחות", "fin", { t: "approve", month: nov, prov: open.prov, sum: open.due + 1000 });

  // ההסכם של המפעיל פג באמצע החודש
  const vendor = w.ops.prov.find((p) => p.name === open.prov)!;
  await must("ops", { t: "provdoc", id: vendor.id, doc: "agreement", until: nov + 14 });
  await block(8, "תשלום על מפגשים אחרי שההסכם פג", "fin", { t: "approve", month: nov, prov: open.prov, sum: open.due });
  w = await m.read();
  const cut = account(w, nov, open.prov);
  if (!(cut.excluded > 0 && cut.due + cut.excluded === open.due && cut.outside.every((x) => x.day > nov + 14))) throw new Error("ניסיון 8: הסכום לא נחתך לפי ההסכם");
  await must("fin", { t: "approve", month: nov, prov: open.prov, sum: cut.due });

  return out.sort((x, y) => x.n - y.n);
}
