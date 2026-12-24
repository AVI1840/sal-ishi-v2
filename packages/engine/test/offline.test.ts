// בלי רשת המסך מציג את התמונה האחרונה ועליה הפעולות שמחכות, מחושבות באותו מנוע.
// הבדיקה: מה שמוצג בלי רשת זהה למה שהשרת יחשב כשהן יגיעו.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { describeAction, preview, remap, shiftId } from "../src/offline";
import type { Action, World } from "../src/types";
import { DAY, mk, run, USERS } from "./fixture";

const COMP: Action[] = [
  { t: "enroll", pid: "p3", svc: "s2", role: "companion" },
  { t: "limit", pid: "p1", st: "ask" },
  { t: "book", pid: "p1", day: DAY + 1, k: "call" },
  { t: "case", nb: "n1", k: "fall", role: "companion", pid: "p1" },
  { t: "noanswer", pid: "p1" },
  { t: "talk", pid: "p1", note: "שיחה טובה", barriers: [], fixes: [{ k: "remind", svc: "s1" }], consent: "voice" },
  { t: "propose", pid: "p3", svc: "s2" },
  { t: "measure", pid: "p1", a: [1, 1, 1, 1, 1, 1] },
  { t: "spent", pid: "p1", k: "call", min: 15 },
  { t: "exit", pid: "p3", why: "moved" },
  { t: "view", pid: "p1" },
  { t: "edit", pid: "p2", phone: "0527654321", address: "הדקל 1" },
  { t: "hospital", pid: "p1", on: true },
  { t: "welcome", pid: "p3", goals: ["people"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "phone" },
];
const VENDOR: Action[] = [
  { t: "report", svc: "s1", day: DAY, n: 2, came: ["e1", "e4"], guests: 0 },
  { t: "fixask", svc: "s1", day: DAY - 7, n: 0, came: [], guests: 0, why: "טעות" },
  { t: "deliver", pid: "p1", eid: "e3", role: "provider" },
  { t: "svcoff", svc: "s1", day: DAY + 7, role: "provider" },
];
/** מה שהמשתמש רואה, בלי היומן: בלי רשת הוא לא מלא */
const seen = (w: World, u: "comp" | "vendor") => {
  const v = view(w, USERS[u]);
  return JSON.parse(JSON.stringify({ people: v.people, past: v.past, services: v.services, req: v.ops.req, cases: v.ops.cases, ses: v.ops.ses, asks: v.ops.asks }));
};

describe("תצוגה בלי רשת", () => {
  it.each([...COMP.map((a) => ["comp", a.t, a] as const), ...VENDOR.map((a) => ["vendor", a.t, a] as const)])("%s %s: כמו בשרת", (u, _, a) => {
    const full = mk();
    const server = run(full, u, a, false).r;
    const local = preview(view(mk(), USERS[u]), USERS[u], [a]);
    expect(local.results[0]!.ok).toBe(server.ok);
    expect(seen(local.world, u)).toEqual(seen(full, u));
  });

  it("רצף של פעולות נבנה לפי הסדר, ולא משנה את התמונה השמורה", () => {
    const base = view(mk(), USERS.comp);
    const before = JSON.stringify(base);
    const x = preview(base, USERS.comp, [{ t: "noanswer", pid: "p1" }, { t: "noanswer", pid: "p1" }]);
    expect(x.world.people.find((p) => p.id === "p1")!.tries).toBe(2);
    expect(JSON.stringify(base)).toBe(before);
  });

  it("פעולה שלא עוברת את הכללים נאמרת מיד, והשאר ממשיכות", () => {
    const x = preview(view(mk(), USERS.vendor), USERS.vendor, [{ t: "report", svc: "s1", day: DAY, n: 9, came: ["e1"], guests: 0 }, VENDOR[0]!]);
    expect(x.results.map((r) => r.ok)).toEqual([false, true]);
    expect(x.results[0]!.say).toBeTruthy();
  });

  it("ביום הבא התמונה השמורה מתקדמת ליום של המכשיר, ומפגש חדש נרשם על היום הזה", () => {
    const x = preview(view(mk(), USERS.vendor), USERS.vendor, [], DAY + 7);
    expect(x.world.day).toBe(DAY + 7);
    const y = preview(view(mk(), USERS.vendor), USERS.vendor, [{ t: "report", svc: "s1", day: DAY + 7, n: 2, came: ["e1", "e4"], guests: 0 }], DAY + 7);
    expect(y.results[0]!.ok).toBe(true);
  });

  it("מזהה שנוצר בלי רשת מתורגם למזהה שהשרת נתן, גם בפעולה שמחכה אחריה", () => {
    const base = view(mk(), USERS.comp);
    const first: Action = { t: "enroll", pid: "p3", svc: "s2", role: "companion" };
    const x = preview(base, USERS.comp, [first]);
    const eid = x.results[0]!.made[0]!;
    // בינתיים אחרים עבדו, והמונה בשרת התקדם
    const full = mk();
    full.seq += 5;
    const from = full.seq;
    run(full, "comp", first, false);
    const map = Object.fromEntries(x.results[0]!.made.map((id) => [id, shiftId(id, from - x.results[0]!.from)]));
    const next = remap({ t: "leave", pid: "p3", eid, role: "companion" }, map);
    expect(run(full, "comp", next, false).r.ok).toBe(true);
    expect(full.people.find((p) => p.id === "p3")!.enr.find((e) => e.status === "active")).toBeUndefined();
  });

  it("תרגום מזהים לא נוגע בטקסט של המשתמש", () => {
    expect(remap({ t: "talk", pid: "p1", note: "e1001 אמר", barriers: [], fixes: [], consent: "voice" }, { e1001: "e1006" })).toMatchObject({ note: "e1001 אמר" });
    expect(shiftId("n1-s12x", 3)).toBe("n1-s15x");
    expect(shiftId("e9", 100)).toBe("e109");
  });

  it("פעולה שלא נקלטה מתוארת במילים של המשתמש", () => {
    const w = view(mk(), USERS.vendor);
    expect(describeAction(w, VENDOR[0]!)).toMatch(/נוכחות.*מועדון/);
    expect(describeAction(view(mk(), USERS.comp), COMP[4]!)).toContain("אדם p1");
  });
});
