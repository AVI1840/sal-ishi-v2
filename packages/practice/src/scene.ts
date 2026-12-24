// מצב הפתיחה של מסכי העבודה: מה מחכה היום להחלטה. נרשם באותן פעולות שהמסכים עצמם שולחים.
import { everyone, person, svcOf } from "@sal-ishi/engine/core";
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
