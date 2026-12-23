// פירוק של חשבון עד המפגש הבודד: המרכיבים מסתכמים לשורה, ואין בפירוק שם של משתתף.
import { describe, expect, it } from "vitest";
import { grant } from "../src/core";
import { T } from "../src/data";
import { drill } from "../src/drill";
import { view } from "../src/access";
import { rosterOn } from "../src/attendance";
import { payments, provPay, type PayDay, type PayLine } from "../src/ops";
import { refuse } from "../src/checks";
import { monthEnd, monthStart } from "../src/util";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { DAY, mk, run } from "./fixture";

const sumOf = (d: PayDay) => (d.full?.[1] ?? 0) + (d.part?.[1] ?? 0) + (d.late?.[1] ?? 0);
const adds = (l: PayLine) => {
  for (const d of l.days) expect(sumOf(d), `${l.s.id} ${d.day}`).toBe(d.sum);
  expect(l.days.reduce((a, d) => a + d.sum, 0), l.s.id).toBe(l.sum);
  expect(l.days.reduce((a, d) => a + (d.full?.[0] ?? 0) + (d.part?.[0] ?? 0), 0), l.s.id).toBe(l.came);
};

describe("פירוק חשבון", () => {
  it("בנתוני התרגול, כל שורות נובמבר מסתכמות מהמרכיבים", () => {
    const w = world(new Date("2026-12-28T10:00:00"));
    const rows = payments(w, monthStart(monthStart(w.day) - 1));
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) for (const l of r.lines) adds(l);
    // יש גם הגעות חלקיות וגם ביטולים מאוחרים, אחרת הבדיקה לא בודקת אותם
    const days = rows.flatMap((r) => r.lines.flatMap((l) => l.days));
    for (const k of ["full", "part", "late"] as const) expect(days.some((d) => d[k]), k).toBe(true);
  });

  it("הגעה שהסל כיסה רק חלק ממנה נספרת כחלקית, וביטול מאוחר בנפרד", () => {
    const w = mk();
    const p1 = w.people.find((p) => p.id === "p1")!;
    const month = monthStart(DAY);
    // בביקור בבית, ביטול ביום עצמו הוא מאוחר והנקודות יורדות
    const s1 = w.services.find((s) => s.id === "s1")!;
    const group = s1.tpl;
    s1.tpl = Object.keys(T).find((k) => T[k]!.kind === "home")!;
    expect(run(w, "citizen", { t: "cancel", pid: "p1", eid: "e1", day: DAY, role: "citizen" }).r.ok).toBe(true);
    s1.tpl = group;
    w.day = DAY + 7;
    // נשארת בסל נקודה אחת
    p1.led.push([w.day, grant(w, p1, w.day) - p1.led.filter((x) => x[0] >= month).reduce((a, x) => a + x[1], 0) - 1, "other"]);
    const sent = run(w, "vendor", { t: "report", svc: "s1", day: w.day, n: 1, came: ["e1"], guests: 0 });
    expect(sent.r.ok).toBe(true);
    // החשבון נספר עד אתמול
    w.day++;
    const l = payments(w, month).flatMap((r) => r.lines).find((x) => x.s.id === "s1")!;
    adds(l);
    expect(l.days.find((d) => d.day === DAY)!.late?.[0]).toBe(1);
    expect(l.days.find((d) => d.day === DAY + 7)!.part).toEqual([1, 1]);
  });

  it("מציג מפגש חסר, ושומר את הפירוק של חשבון שאושר גם אחרי תיקון", () => {
    const w = mk();
    const month = monthStart(DAY);
    run(w, "vendor", { t: "report", svc: "s1", day: DAY, n: 2, came: ["e1", "e4"], guests: 0 });
    w.day = monthEnd(month);
    const row = () => payments(w, month).find((r) => r.prov === "מפעיל א")!;
    const before = drill(w, row());
    const s1 = before.find((l) => l.s.id === "s1")!;
    expect(s1.sessions.some((x) => x.missing)).toBe(true);
    const one = s1.sessions.find((x) => x.day === DAY)!;
    expect(one).toMatchObject({ came: 2, missing: false, changed: false });
    expect(one.rec).toMatchObject({ n: 2, guests: 0, rev: 1 });
    expect(JSON.stringify(before)).not.toMatch(/"first"|"last"/);
  });
});

describe("נתוני התרגול לפירוק", () => {
  const w = world(new Date("2026-12-28T10:00:00"));
  const nov = monthStart(monthStart(w.day) - 1);
  const studio = USERS.find((u) => u.id === "studio")!;

  it("לכל מפגש בחודש הקודם ובנוכחי שיש בו נוכחות יש רשומה עם מדווח", () => {
    for (const r of payments(w, nov)) for (const l of drill(w, r)) for (const x of l.sessions) if (l.s.hour && !x.missing && x.came) expect(x.rec?.by, `${l.s.id} ${x.day}`).toBeTruthy();
  });

  it("המפעיל רואה איזה מפגש מעכב את התשלום, ויכול לבקש לדווח עליו גם אחרי יותר משבוע", () => {
    const v = view(w, studio);
    const gap = provPay(v, "סטודיו תנועה", nov).missing;
    expect(gap).toHaveLength(1);
    const { svc, day } = gap[0]!;
    expect(w.day - day).toBeGreaterThan(7);
    const roster = rosterOn(v, svc, day);
    expect(roster.length).toBe(rosterOn(w, svc, day).length);
    const came = roster.slice(0, 2).map((m) => m.e.id);
    expect(refuse(w, { t: "fixask", svc, day, n: 2, came, guests: 0, why: "הדף נמצא באיחור" }, studio)).toBeNull();
  });
});

describe("החודש הקודם בנתוני התרגול", () => {
  // גם בסוף חודש ובתחילת חודש: מפגש אחד חסר אצל אותו מפעיל, ויש חשבונות שכבר אושרו
  it.each(["2026-12-27", "2026-12-29", "2027-01-04", "2027-03-02"])("ביום %s", (day) => {
    const w = world(new Date(`${day}T10:00:00`));
    const rows = payments(w, monthStart(monthStart(w.day) - 1));
    expect(rows.find((r) => r.prov === "סטודיו תנועה")!.gaps).toBe(1);
    expect(rows.filter((r) => r.paid).length).toBeGreaterThan(5);
  });
});
