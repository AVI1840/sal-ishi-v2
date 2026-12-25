// למי לפנות היום ולמה. כלל אחד לכל סיבה, לפי סדר חומרה קבוע וגלוי.
import { tplBy } from "./catalog";
import { isBody, MEASURE_EVERY, T, WALLET } from "./data";
import { active, compNow, hits, isOff, lastCame, svcOf, tpl, trailing, util30 } from "./core";
import { backAt, regress, slipping, stageDue, stageOf, stepDue, suggestStage, STAGE } from "./care";
import { idle } from "./policy";
import type { Person, World } from "./types";
import { ago, monthEnd, pct, rel, wd } from "./util";

export type Reason = "hospital" | "callback" | "closed" | "new" | "missed" | "offer" | "inactive" | "first" | "risk" | "low" | "half" | "level3" | "review" | "meal" | "back" | "wake" | "regress" | "stage" | "measure" | "routine" | "safe" | "booked";
export interface Item {
  p: Person;
  r: Reason;
  sev: number;
  since: number;
  due: number;
  title: string;
  why: string;
  todo: string;
  eid?: string;
}
export const REASON: Record<Reason, { name: string; tone: "red" | "amber" | "blue"; rule: string }> = {
  hospital: { name: "אשפוז", tone: "red", rule: "דווח אשפוז" },
  callback: { name: "ביקש שיחה", tone: "red", rule: "לחזור עד סוף יום העבודה הבא" },
  safe: { name: "בירור בטיחות", tone: "red", rule: "נאמר להימנע מפעילות: לברר לפני שמציעים" },
  booked: { name: "נקבע להיום", tone: "amber", rule: "המועד שקבעת" },
  closed: { name: "שירות נסגר", tone: "red", rule: "השירות נסגר וצריך חלופה" },
  new: { name: "חדש", tone: "red", rule: "שיחת היכרות תוך יומיים מהשיבוץ" },
  missed: { name: "לא הגיע", tone: "red", rule: "שני מפגשים רצופים בלי הגעה" },
  offer: { name: "הצעה בלי תשובה", tone: "amber", rule: "יומיים בלי תשובה להצעה" },
  inactive: { name: "אין פעילות", tone: "red", rule: "שלושה שבועות בלי פעילות" },
  first: { name: "עוד לא התחיל", tone: "amber", rule: "14 ימים מההצטרפות בלי שירות ראשון" },
  risk: { name: "הרשמה עם קושי ידוע", tone: "amber", rule: "נרשם לבד לשירות שפוגש קושי פתוח" },
  low: { name: "מימוש נמוך", tone: "amber", rule: "מימוש מתחת לדגל האדום" },
  half: { name: "חצי שנה בתוכנית", tone: "blue", rule: "שישה חודשים: לבחור את המשך הליווי" },
  level3: { name: "הערכת מצב", tone: "blue", rule: "ברמה 3: הערכה יזומה אחרי שלושה חודשים" },
  review: { name: "בחינה משותפת", tone: "amber", rule: "כמעט לא משתתף: בחינה עם הרכז" },
  meal: { name: "ארוחות מסתיימות", tone: "amber", rule: "שבוע לפני סוף התקופה בוחנים מחדש" },
  back: { name: "סוף השהיה", tone: "amber", rule: "שבוע לפני סוף ההשהיה מתקשרים" },
  wake: { name: "שימוש יורד בליווי מצומצם", tone: "amber", rule: "מתחת לסף שנקבע: לבחון חזרה לליווי מלא" },
  regress: { name: "סימן לנסיגה", tone: "amber", rule: "הסימנים מתאימים לשלב נמוך מזה שאושר" },
  stage: { name: "עדכון שלב", tone: "blue", rule: "הגיע מועד העדכון של שלב ההתפתחות" },
  measure: { name: "מועד מדידה", tone: "blue", rule: "מדידה בכניסה, אחרי שלושה חודשים, ובסוף כל שנה" },
  routine: { name: "שיחת שגרה", tone: "blue", rule: "45 ימים בלי שיחה" },
};
/** ימי עבודה א׳ עד ה׳ */
export function workdays(from: number, n: number) {
  let d = from;
  while (n > 0) if (wd(++d) < 5) n--;
  return d;
}

export function flag(w: World, p: Person): Item | null {
  if (p.joined > w.day) return null;
  const h = p.handled ?? -1e9;
  const mk = (r: Reason, sev: number, since: number, title: string, why: string, todo: string, eid?: string): Item => ({ p, r, sev: sev + Math.min(12, Math.max(0, w.day - since)), since, due: workdays(since, r === "hospital" || r === "callback" ? 1 : w.rules.sla), title, why, todo, eid });
  const he = p.g === "m";
  if (p.hospital !== undefined && h < p.hospital) return mk("hospital", 100, p.hospital, `${he ? "אושפז" : "אושפזה"} ${rel(p.hospital, w.day)}`, "המפגשים הוקפאו והנקודות חזרו לארנק. המפעילים עודכנו.", "לברר מה המצב ומתי השחרור");
  if (p.callback !== undefined) return mk("callback", 92, p.callback, `${he ? "ביקש" : "ביקשה"} שיחזרו ${he ? "אליו" : "אליה"} ${rel(p.callback, w.day)}`, "הבקשה נשלחה מהאפליקציה או מהמוקד.", "להתקשר עד סוף היום");
  if (p.snooze !== undefined && p.snooze > w.day) return null;
  if (p.visit && p.visit.day <= w.day && h < p.visit.day) return mk("booked", 76, p.visit.day, `${p.visit.k === "visit" ? "ביקור בית" : "שיחה"} שקבעת ${rel(p.visit.day, w.day)}`, p.goals.length ? "המועד סוכם מראש." : "שיחת היכרות. עוד לא ידוע מה חשוב ומה מקשה.", p.visit.k === "visit" ? "לבקר, ולתעד כאן" : "להתקשר, ולתעד כאן");
  if (!p.goals.length) return p.comp ? mk("new", 78, Math.max(p.joined, p.assigned ?? p.joined), "שיחת היכרות", "הצטרפות חדשה. עוד לא ידוע מה חשוב ומה מקשה.", "להכיר, למדוד ולבחור יחד שירות ראשון") : null;
  if (p.limit?.st === "ask" && h < w.day) return mk("safe", 82, p.limit.day, "לברר איזו פעילות מתאימה", active(p).some((e) => isBody(tpl(svcOf(w, e.svc)))) ? "יש כבר פעילות גופנית בסל. לברר לפני המפגש הבא." : "עד הבירור לא מוצעת פעילות גופנית.", "לברר מול הגורם המטפל, ולסמן כאן מה הוחלט");
  if (p.lost && h < p.lost.day) return mk("closed", 80, p.lost.day, `${tplBy(w, p.lost.tpl)!.name} נסגר`, "המפעיל הפסיק. הנקודות חזרו לארנק.", "להציע חלופה באותו תחום");
  const m = w.day - p.joined;
  const gone = p.track?.k === "pause";
  if (p.track?.until !== undefined && p.track.until - w.day <= 7 && h < p.track.until - 7) return mk("back", 55, p.track.until - 7, "ההשהיה מסתיימת", "אפשר לחזור בכל רגע, גם לפני הזמן.", "לשאול מה השתנה ומה מתאים עכשיו");
  if (gone) return null;
  const act = active(p);
  const meal = act.find((e) => e.until !== undefined && e.until - w.day <= 7 && h < e.until - 7);
  if (meal) return mk("meal", 57, meal.until! - 7, "תקופת הארוחות מסתיימת", `${meal.note ?? ""}`.trim() || "ארוחה חמה לתקופה מוגבלת.", "לבחון אם עוד צריך", meal.id);
  const wait = p.enr.find((e) => e.status === "proposed" && w.day - e.start >= 2);
  if (wait) return mk("offer", 58, wait.start + 2, `ההצעה ל${tpl(svcOf(w, wait.svc)).short} מחכה לתשובה`, `נשלחה ${rel(wait.start, w.day)}. אולי לא נראתה.`, "להתקשר ולשאול");
  let worst: Item | null = null;
  for (const e of act) {
    const n = trailing(e, h);
    if (n < 2) continue;
    const s = svcOf(w, e.svc);
    const first = e.att[e.att.length - n + 1]?.[0] ?? w.day;
    const b = hits(p, s, e);
    const it = mk("missed", 64 + n * 5, first, `${n === 2 ? "שני" : n} מפגשים ${he ? "שלא הגיע" : "שלא הגיעה"} ל${tpl(s).short}`, b.length ? `יש קושי פתוח שיכול להסביר את זה.` : "אין קושי ידוע שמסביר את זה.", "להבין מה קרה ולהציע פתרון", e.id);
    if (!worst || it.sev > worst.sev) worst = it;
  }
  if (worst) return worst;
  const lc = lastCame(p);
  const seen = lc > -1e8;
  if (seen && w.day - Math.max(lc, h) >= 21) return mk("inactive", 74, Math.max(lc, h) + 21, `${Math.floor((w.day - lc) / 7)} שבועות בלי פעילות`, `פעילות אחרונה ${ago(w.day - lc)}. עלול להעיד על ירידה במצב.`, "שיחה, ואם אין מענה ביקור בית");
  if (!seen && w.day - Math.max(p.joined, h) >= 14) return mk("first", 60, p.joined + 14, `${w.day - p.joined} ימים בתוכנית ועוד אין שירות`, act.length ? "יש הרשמה, אבל עוד לא הייתה הגעה." : "עוד לא נבחר שירות.", "לבחור יחד שירות ראשון");
  const risky = act.find((e) => e.by === "citizen" && !e.was && e.start > w.day - 6 && e.start > h && !e.att.length && hits(p, svcOf(w, e.svc), e).some((b) => b !== "digital"));
  if (risky) return mk("risk", 56, risky.start, `${he ? "נרשם" : "נרשמה"} לבד ל${tpl(svcOf(w, risky.svc)).short}`, "יש קושי פתוח שפוגש את השירות הזה. שיחה קצרה לפני המפגש הראשון עוזרת.", "לסגור את הקושי לפני המפגש הראשון", risky.id);
  // בליווי מצומצם: ירידה בשימוש מחזירה את האדם לרשימה. שאר הבדיקות של ליווי מלא לא חלות, והמדידה חלה על כולם
  const light = p.track?.k === "light";
  if (light && w.day - h >= 14 && slipping(w, p)) return mk("wake", 54, w.day - 3, `${pct(util30(w, p))} מהסל בליווי מצומצם`, `מתחת ל-${pct(backAt(w))} בודקים אם לחזור לליווי מלא.`, "לברר מה השתנה, ולהחליט יחד על רמת הליווי");
  if (!light && p.level === 3 && m >= w.rules.policy.reviewL3 && m < w.rules.policy.reviewL3 + 45 && (p.rev ?? -1e9) < p.joined + w.rules.policy.reviewL3 - 7) return mk("level3", 28, p.joined + w.rules.policy.reviewL3, "הערכת מצב ברמה 3", "מה עובד, מה קשה, ואם צריך מסלול אחר.", "לבחור יחד איך ממשיכים");
  if (!light && (p.care?.at(-1)?.day ?? -1e9) < w.day - 14 && (p.rev ?? -1e9) < w.day - 60 && idle(w, p)) return mk("review", 50, w.day - 3, "כמעט לא משתתפים בתוכנית", "סירוב הוא סימן שההצעה לא מתאימה, לא סיבה לסיים.", "לבחון עם הרכז: התאמה, ליווי שימור או השהיה");
  if (!light && w.day - p.joined >= 35 && w.day - h >= 14) {
    const u = util30(w, p);
    if (u < w.rules.redFlag) {
      const left = monthEnd(w.day) - w.day;
      return mk("low", 40 + (w.rules.redFlag - u) * 20, w.day - 3, `מימוש ${pct(u)} מהסל`, `${Math.round(u * WALLET)} מתוך ${WALLET} נקודות ב-30 הימים האחרונים. ${left} ימים לסוף החודש.`, "להוסיף שירות שמתאים");
    }
  }
  const { lightAfter, lightEvery, halfTo } = w.rules.policy;
  if (stepDue(w, p)) return mk("half", 30, p.joined + lightAfter, "מועד המעבר לליווי מצומצם", util30(w, p) < backAt(w) ? "לפי המסלול הגיע הזמן, אבל השימוש נמוך. ההצעה: להישאר בליווי מלא ולבדוק שוב בעוד רבעון." : "לפי המסלול עוברים לשיחה תקופתית ולמענה להתרעות. השימוש יציב.", "להחליט יחד, ולרשום גם אם נשארים");
  if (!light && p.route?.id !== "step" && m >= lightAfter && m < lightAfter + 20 && h < p.joined + lightAfter - 2) return mk("half", 26, p.joined + lightAfter, "חצי שנה בתוכנית", p.route?.id === "full" ? "במסלול הזה הליווי המלא נמשך. מעבר לליווי מצומצם רק לבקשת האדם." : halfTo === "light" ? "ברירת המחדל היא מעבר לליווי מצומצם, למי שמתאים לו." : halfTo === "full" ? "ברירת המחדל היא המשך ליווי מלא. מי שמבקש יכול לעבור לליווי מצומצם." : "ברירת המחדל עוד לא נקבעה. אפשר להמשיך, או לעבור לליווי מצומצם.", "לבחור יחד איך ממשיכים");
  const ms = p.meas[p.meas.length - 1];
  if (!isOff(w, "measure")) {
    if (!ms && m >= 7) return mk("measure", 24, p.joined + 7, "חסרה מדידת כניסה", "בלי מדידה בהתחלה אי אפשר לדעת מה השתנה.", "למלא שש שאלות בשיחה");
    const next = nextMeasure(p);
    if (next !== null && w.day >= next + 10) return mk("measure", 20, next, "הגיע הזמן למדידה חוזרת", `המדידה האחרונה ${ago(w.day - ms!.day)}.`, "למלא שש שאלות בשיחה");
  }
  if (w.day - h >= 14 && regress(w, p)) { const s = stageOf(p)!; const g = suggestStage(w, p); return mk("regress", 38, w.day - 3, `אושר שלב ${s.n}, ${STAGE[s.n].name}. הסימנים מתאימים לשלב ${g.n}`, `${g.why.join(". ")}.`, "לברר מה קרה, ולעדכן שלב אם צריך"); }
  const sd = stageDue(w, p);
  if (sd !== null && w.day >= sd) { const s = stageOf(p); return mk("stage", 18, sd, s ? `השלב עודכן לאחרונה ${ago(w.day - s.day)}` : "עוד לא נקבע שלב", "המערכת מציעה שלב לפי ההגעות, ואת מאשרת או משנה.", "לאשר שלב, לחיצה אחת"); }
  const every = light ? lightEvery : 45;
  if (w.day - p.lastContact >= every) return mk("routine", 12, p.lastContact + every, `שיחה אחרונה ${ago(w.day - p.lastContact)}`, light ? "ליווי מצומצם, עם שיחה תקופתית." : "אין סימן לבעיה.", "שיחת שלום קצרה");
  return null;
}
/** מתי המדידה הבאה: שלושה חודשים אחרי הכניסה, ואז בסוף כל שנה בתוכנית */
export const nextMeasure = (p: Person): number | null => (!p.meas.length ? null : p.meas.length === 1 ? p.meas[0]!.day + MEASURE_EVERY : p.joined + 365 * (p.meas.length - 1));
export const queue = (w: World, comp: string): Item[] =>
  w.people.filter((p) => compNow(w, p) === comp).map((p) => flag(w, p)).filter((x): x is Item => !!x).sort((a, b) => b.sev - a.sev);
/** כמה שיחות מלווה מספיקה ביום. השאר ממתין בתור, לפי אותו סדר */
export const DAILY = 8;
export function today(w: World, comp: string): { first: Item[]; rest: Item[] } {
  // מי ששוחחו איתו היום לא חוזר לרשימה של היום, אלא אם ביקש שוב שיחזרו אליו
  const all = queue(w, comp).filter((i) => i.p.handled !== w.day || i.r === "callback");
  return { first: all.slice(0, DAILY), rest: all.slice(DAILY) };
}
