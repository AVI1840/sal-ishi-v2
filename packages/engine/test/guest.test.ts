// אורח במפגש: המלווה משייכת אדם שהגיע בלי להיות רשום, ורק אז נרשמים הגעה וחיוב.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { payments } from "../src/ops";
import type { Action } from "../src/types";
import { monthStart } from "../src/util";
import { DAY, mk, run, USERS, type Uid } from "./fixture";

const person = (w: ReturnType<typeof mk>, id: string) => w.people.find((p) => p.id === id)!;
const report = (guests: number): Action => ({ t: "report", svc: "s1", day: DAY, n: 1 + guests, came: ["e1"], guests });
const guest: Action = { t: "guest", svc: "s1", day: DAY, pid: "p3" };
const withGuest = () => {
  const w = mk();
  expect(run(w, "vendor", report(1)).r.ok).toBe(true);
  return w;
};
const no = (w: ReturnType<typeof mk>, u: Uid, a: Action, say: RegExp) => {
  const x = run(w, u, a);
  expect(x.r.ok, x.r.say).toBe(false);
  expect(x.r.say).toMatch(say);
  expect(x.entries).toHaveLength(0);
};

describe("אורח במפגש", () => {
  it("המלווה רואה מפגשים עם אורח שעוד לא שויך, בלי שמות", () => {
    const w = withGuest();
    expect(view(w, USERS.comp).agg!["guests|"]).toEqual([{ svc: "s1", day: DAY, left: 1 }]);
  });

  it("שיוך יוצר הגעה וחיוב, והמפגש נשאר עם אותו מספר בחדר", () => {
    const w = withGuest();
    const p = person(w, "p3");
    const before = p.led.length;
    w.day = DAY + 1;
    const paid = () => payments(w, monthStart(DAY)).find((r) => r.prov === "מפעיל א")!.sum;
    const was = paid();
    const x = run(w, "comp", guest);
    expect(x.r).toMatchObject({ ok: true, say: "האורח שויך, וההגעה נרשמה" });
    const rec = w.ops.ses![`s1|${DAY}`]!;
    expect(rec).toMatchObject({ n: 2, guests: 0, rev: 2 });
    expect(rec.came).toHaveLength(2);
    expect(p.led.length).toBe(before + 1);
    expect(paid()).toBeGreaterThan(was);
    expect(p.enr.at(-1)).toMatchObject({ svc: "s1", status: "ended", start: DAY, end: DAY });
    expect(view(w, USERS.comp).agg!["guests|"]).toEqual([]);
    // אחרי השיוך אפשר עדיין לתקן את המפגש, והאורח נשאר ברשימה
    expect(run(w, "coord", { t: "fix", svc: "s1", day: DAY, rev: 2, n: 1, came: [rec.came[1]!], guests: 0, why: "סומן בטעות" }).r.ok).toBe(true);
  });

  it("לא משייכים בלי אורח פנוי, למאושפז, למי שכבר רשום במפגש או לשעה חופפת", () => {
    const none = mk();
    run(none, "vendor", report(0));
    no(none, "comp", guest, /אין במפגש אורח/);
    no(mk(), "comp", guest, /לא דווח/);

    const sick = withGuest();
    person(sick, "p3").hospital = DAY;
    no(sick, "comp", guest, /לא (מגיע|מגיעה) ביום הזה/);

    const here = withGuest();
    no(here, "comp", { ...guest, pid: "p1" } as Action, /כבר (רשום|רשומה) במפגש/);

    const busy = withGuest();
    person(busy, "p3").enr.push({ id: "e-walk", svc: "s6", start: DAY - 7, status: "active", by: "companion", att: [[DAY, "came"]] });
    no(busy, "comp", guest, /באותו זמן/);
  });

  it("רק המלווה של האדם משייכת", () => {
    const w = withGuest();
    for (const u of ["vendor", "coord", "fin", "citizen"] as Uid[]) no(w, u, guest, /./);
  });
});
