// מצב הפתיחה של מסכי העבודה: מה מחכה היום להחלטה. נרשם באותן פעולות שהמסכים עצמם שולחים.
import { came, everyone, person, svcOf, util30 } from "@sal-ishi/engine/core";
import { SMALL } from "@sal-ishi/engine/data";
import { fund } from "@sal-ishi/engine/policy";
import { flag, queue } from "@sal-ishi/engine/triage";
import type { Action, Session, World } from "@sal-ishi/engine/types";
import { monthStart, wd } from "@sal-ishi/engine/util";
import { ENGINE } from "@sal-ishi/engine/version";
import { apply } from "@sal-ishi/engine/world";
import { STORY } from "./shape";
import { LEAD } from "./simulate";

/** מפעילים שנשאר אצלם משהו פתוח מהחודש הקודם, ולכן החשבון שלהם עוד לא אושר */
const ASK = "מנוע חשיבה";
const DISPUTE = "קול ולב";

/** כמה אנשים אצל רונית מגיעים פחות בחודש האחרון, ועוד לא עלו כפנייה */
const DRIFT = 3;
/** רץ לפני בניית רשומות המפגשים, כדי שהנוכחות, החיוב והרשומות יתאימו זה לזה */
export function drift(w: World) {
  let left = DRIFT;
  const before = (p: World["people"][number]) => came(p, w.day - 56, w.day - 28);
  for (const p of w.people.filter((x) => x.comp === LEAD && x.id !== STORY.sample.pid && x.goals.length && before(x) >= 6).sort((a, b) => before(b) - before(a) || a.id.localeCompare(b.id))) {
    if (!left) return;
    if (p.hospital !== undefined || flag(w, p)) continue;
    const was = { att: p.enr.map((e) => e.att), led: p.led, sub: p.sub };
    // בשבוע האחרון ממשיכים להגיע, ובשלושת השבועות שלפניו נשאר מפגש אחד מכל שלושה
    let i = 0;
    for (const e of p.enr) e.att = e.att.map((a): typeof a => {
      if (a[1] !== "came" || a[0] < w.day - 28 || a[0] >= w.day - 7 || i++ % 3 === 0) return a;
      const paid = (l: [number, number, string]) => !(l[0] === a[0] && l[2] === e.id);
      p.led = p.led.filter(paid);
      if (p.sub) p.sub = p.sub.filter(paid);
      return [a[0], "cancelled"];
    });
    if (!flag(w, p) && came(p, w.day - 28, w.day) <= before(p) * 0.6) left--;
    else {
      p.enr.forEach((e, k) => (e.att = was.att[k]!));
      p.led = was.led;
      p.sub = was.sub;
    }
  }
}

/** בפסגת זאב יש לפחות קבוצה שלמה שצריכה יד, כדי שהתא שלה לא יוסתר בשדה הנקודות */
export function quiet(w: World) {
  const old = w.people.filter((p) => p.nb === "pz" && p.joined <= w.day - 35);
  const low = (p: World["people"][number]) => util30(w, p) < w.rules.redFlag;
  let left = SMALL - old.filter(low).length;
  for (const p of old.filter((x) => x.comp !== LEAD && x.id !== STORY.sample.pid && x.goals.length && x.hospital === undefined && !low(x)).sort((a, b) => util30(w, a) - util30(w, b) || a.id.localeCompare(b.id))) {
    if (left <= 0) return;
    const was = { att: p.enr.map((e) => e.att), led: p.led, sub: p.sub };
    // רוב ההגעות של החודש האחרון בוטלו מראש
    for (const e of p.enr) e.att = e.att.map((a): typeof a => {
      if (a[1] !== "came" || a[0] < w.day - 30 || low(p)) return a;
      const other = (l: [number, number, string]) => !(l[0] === a[0] && l[2] === e.id);
      p.led = p.led.filter(other);
      if (p.sub) p.sub = p.sub.filter(other);
      return [a[0], "cancelled"];
    });
    if (low(p)) left--;
    else {
      p.enr.forEach((e, k) => (e.att = was.att[k]!));
      p.led = was.led;
      p.sub = was.sub;
    }
  }
}

export function scene(w: World): string[] {
  const today = w.day;
  const run = (a: Action, by: string, day = today) => {
    w.day = day;
    apply(w, a, { by, engine: ENGINE });
    w.day = today;
  };
  // ההכרעה על משקלי ההתאמה נרשמת כגרסת כללים. ברירת המחדל של המנוע לא משתנה
  run({ t: "rules", rules: { weights: { ...w.rules.weights, motivation: 30, prevention: 25 } }, label: "מה שחשוב לאדם 30%, מניעת הידרדרות 25%" }, "state");

  // לאזרח לדוגמה כבר הוצעו שני מוצרים לבית, והוא אמר לא. השאר פתוחים לבחירה
  for (const key of ["aids", "bars"]) person(w, STORY.sample.pid).dismissed[key] = "no";

  // החודש הקודם: בקשות תיקון והגעה אחת במחלוקת. דיווח חסר כבר קיים
  const from = monthStart(monthStart(today) - 1);
  const last = (prov: string): Session[] => Object.values(w.ops.ses ?? {}).filter((r) => r.day >= from && r.day < monthStart(today) && r.came.length > 1 && svcOf(w, r.svc).provider === prov).sort((a, b) => b.day - a.day);
  const fix = (r: Session | undefined) => r && run({ t: "fixask", svc: r.svc, day: r.day, n: r.n - 1, came: r.came.slice(1), guests: r.guests, why: "שם אחד סומן בטעות" }, "studio");
  fix(last(ASK)[0]);
  // אצל מפעיל נוסף גם הגעה במחלוקת, בשכונה אחרת
  const [first, ...rest] = last(DISPUTE).filter((r) => svcOf(w, r.svc).nb !== "pz");
  fix(first);
  const all = everyone(w);
  for (const r of rest) {
    const eid = r.came[0]!;
    const p = all.find((x) => x.enr.some((e) => e.id === eid));
    if (!p) continue;
    run({ t: "verify", pid: p.id, eid, svc: r.svc, day: r.day, came: false }, p.comp);
    break;
  }

  // אצל רונית: אשפוז, בקשה לשיחה ובירור בטיחות, לצד מה שעלה מעצמו
  const calm = w.people.filter((p) => p.comp === LEAD && p.id !== STORY.sample.pid && p.goals.length && p.hospital === undefined && !flag(w, p));
  const have = new Set(queue(w, LEAD).map((i) => i.r));
  const [b, c] = [calm[11], calm[13]];
  // מי שמאושפז לא רשום היום לאף קבוצה, כדי שרשימות הנוכחות של היום נשארות כמו שהן
  const free = calm.find((p) => p !== b && p !== c && !p.enr.some((e) => e.status === "active" && svcOf(w, e.svc).days.includes(wd(today))));
  if (free && !have.has("hospital")) free.hospital = today - 1;
  if (b && !have.has("callback")) b.callback = today - 1;
  if (c && !have.has("safe")) c.limit = { st: "ask", day: today - 1, by: "רונית" };

  const d = calm[15];
  if (d && !have.has("offer")) {
    const s = w.services.find((x) => x.nb === d.nb && x.tpl === "talkgrp")!;
    run({ t: "propose", pid: d.id, svc: s.id }, "ronit", today - 3);
  }

  // תקציב הקהילה של החודש: מפגשים משותפים שכבר התקיימו
  for (const [back, what, share] of [[9, "מפגש שכונתי", 0.22], [2, "ארוחת בוקר משותפת", 0.16]] as const) {
    const day = Math.max(monthStart(today), today - back);
    w.day = day;
    const sum = Math.round((fund(w, "pz").total * share) / 10) * 10;
    w.day = today;
    run({ t: "comm", nb: "pz", sum, what }, "ops-pz", day);
  }
  return [ASK, DISPUTE];
}
