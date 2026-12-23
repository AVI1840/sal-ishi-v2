// אותן בדיקות רצות על שלושה: המנוע לבד, האחסון של הדפדפן והשרת מול Postgres. כלל שקיים רק באחד מהם מכשיל אותן.
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import type { User } from "../src/access";
import type { Action, World } from "../src/types";
import { ENGINE, type Answer, type Event } from "../src/step";

export interface Side {
  act(u: User, a: Action, id: string): Promise<Answer>;
  world(): World;
  /** מה נרשם ביומן, לפי הסדר */
  events(): Promise<Event[]>;
  /** בונה את המצב מחדש מהיומן בלבד */
  rebuild(): Promise<void>;
}
export function contract(open: () => Promise<Side>) {
  const pick = (w: World) => {
    const p = w.people.find((x) => x.comp === "pz-c0" && x.goals.length && x.hospital === undefined)!;
    const other = w.people.find((x) => x.comp === "pz-c1")!;
    const me: User = { id: "comp", name: "מלווה", role: "companion", comp: "pz-c0" };
    return { p, other, me };
  };
  it("פעולה מותרת: מתבצעת, נרשמת עם גרסת מנוע וכללים, ומחזירה תשובה", async () => {
    const s = await open();
    const { p, me } = pick(s.world());
    const tries = p.tries, id = randomUUID(), n = (await s.events()).length;
    const r = await s.act(me, { t: "noanswer", pid: p.id }, id);
    expect(r).toMatchObject({ ok: true, event: { id, actor: "comp", role: "companion", engine: ENGINE, rules: s.world().rules.version, action: { t: "noanswer", pid: p.id } } });
    expect(s.world().people.find((x) => x.id === p.id)!.tries).toBe(tries + 1);
    const es = await s.events();
    expect(es.length).toBe(n + 1);
    expect(es.at(-1)).toMatchObject({ id, actor: "comp", engine: ENGINE });
  });
  it("פעולה אסורה: לא משנה דבר, לא נרשמת, ומחזירה סיבה בעברית", async () => {
    const s = await open();
    const { p, other, me } = pick(s.world());
    const svc = s.world().services.find((x) => x.nb === "pz" && x.hour)!;
    const before = JSON.stringify(s.world()), n = (await s.events()).length;
    const no: [User, Action][] = [
      [me, { t: "noanswer", pid: other.id }],
      [me, { t: "pay", month: -21, prov: svc.provider, sum: 1 }],
      [{ id: "prov", name: "מפעיל", role: "provider", prov: "אחר" }, { t: "roll", svc: svc.id, came: [] }],
      [{ id: "cit", name: "אדם", role: "citizen", pid: p.id }, { t: "callback", pid: other.id }],
      [{ id: "st", name: "מטה", role: "state" }, { t: "view", pid: p.id }],
      [{ id: "hq", name: "ניהול", role: "ops", hq: true }, { t: "tick", days: 1 }],
      [{ id: "hq", name: "ניהול", role: "ops", hq: true }, { t: "לא קיים" } as unknown as Action],
    ];
    for (const [u, a] of no) {
      const r = await s.act(u, a, randomUUID());
      expect(r.ok, a.t).toBe(false);
      if (!r.ok) expect(r.why).toMatch(/[א-ת]{2}/);
    }
    expect(JSON.stringify(s.world())).toBe(before);
    expect((await s.events()).length).toBe(n);
  });
  it("אותו מזהה פעמיים נרשם ומתבצע פעם אחת", async () => {
    const s = await open();
    const { p, me } = pick(s.world());
    const id = randomUUID(), tries = p.tries;
    await s.act(me, { t: "noanswer", pid: p.id }, id);
    const n = (await s.events()).length;
    expect((await s.act(me, { t: "noanswer", pid: p.id }, id)).ok).toBe(true);
    expect((await s.events()).length).toBe(n);
    expect(s.world().people.find((x) => x.id === p.id)!.tries).toBe(tries + 1);
  });
  it("קליטת קובץ: שמות לא נכנסים ליומן, ונשארים בתיק גם אחרי בנייה מחדש", async () => {
    const s = await open();
    const hq: User = { id: "hq", name: "ניהול", role: "ops", hq: true };
    const row = { ext: "T-1", first: "בדיקה", last: "ט", g: "f" as const, age: 80, level: 2 as const, lang: "עברית", phone: "050-555-0999", alone: true, mobility: "walk" as const };
    expect((await s.act(hq, { t: "import", nb: "pz", file: "f", rows: [row], bad: 0 }, randomUUID())).ok).toBe(true);
    expect(JSON.stringify(await s.events())).not.toContain("050-555-0999");
    expect(s.world().people.find((x) => x.ext === "T-1")).toMatchObject({ first: "בדיקה", phone: "050-555-0999" });
    const print = JSON.stringify(s.world());
    await s.rebuild();
    expect(JSON.stringify(s.world())).toBe(print);
  });
}
