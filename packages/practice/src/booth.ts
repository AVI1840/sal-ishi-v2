// הדוכן: המבקר ממלא את הסל של חיים, והשבוע הוא התוצאה. כל הכללים כאן ובמנוע, והמסך רק מציג.
import { active, check, perMonth, person, slot, svcOf, tpl, wallet } from "@sal-ishi/engine/core";
import { ASK, isBody, WALLET } from "@sal-ishi/engine/data";
import { among, type Filter } from "@sal-ishi/engine/find";
import { helpers, options, type Option } from "@sal-ishi/engine/fixes";
import { match, ranked, type Match } from "@sal-ishi/engine/match";
import type { BarrierId, Fix, GoalId, Person, Service, World } from "@sal-ishi/engine/types";
import { apply, HAIM, slipOf } from "./story";

const haim = (w: World) => person(w, HAIM);
const nameOf = (w: World, id: string) => tpl(svcOf(w, id)).name;
/** כל מה שבסל, לפי חודש מלא. מוצר נספר פעם אחת */
const usedOf = (w: World) => active(haim(w)).reduce((a, e) => a + perMonth(svcOf(w, e.svc)), 0);

/** למה אי אפשר לבחור, במילים של המבקר. אין סיבה: אפשר */
function why(w: World, s: Service): string | undefined {
  const b = check(w, haim(w), s);
  if (b?.code === "full") return "הקבוצה מלאה";
  const over = usedOf(w) + perMonth(s) - WALLET;
  if (b?.code === "month" || (!b && over > 0)) return over === 1 ? "חסרה נקודה אחת" : over > 0 ? `חסרות ${over} נקודות` : b!.text;
  return b?.text;
}

/** fits: מתאים למה שנבחר שחשוב. on: כבר בסל. no: למה אי אפשר */
export interface Card { m: Match; fits: boolean; on?: string; no?: string }

/** כל מה שאפשר לראות בסל השירותים בשכונה, אחד מכל סוג. מה שמתאים ראשון */
export function shelf(w: World, goals: GoalId[], f: Filter = {}): Card[] {
  const p = { ...haim(w), goals };
  const mine = new Map(active(p).map((e) => [e.svc, e.id]));
  const best = new Map<string, Card>();
  const rank = (c: Card) => (c.on ? 2 : c.no ? 0 : 1);
  for (const s of w.services) {
    if (s.nb !== p.nb || s.status) continue;
    const on = mine.get(s.id);
    const c: Card = { m: match(w, p, s), fits: tpl(s).goals.some((g) => goals.includes(g)), on, no: on ? undefined : why(w, s) };
    const old = best.get(s.tpl);
    if (!old || rank(c) > rank(old) || (rank(c) === rank(old) && c.m.score > old.m.score)) best.set(s.tpl, c);
  }
  // הסדר לא תלוי במה שכבר נבחר, כדי שכרטיסים לא יקפצו אחרי כל נגיעה
  const all = [...best.values()].sort((a, b) => Number(b.fits) - Number(a.fits) || b.m.score - a.m.score);
  if (!f.cat && !f.q?.trim()) return all;
  const ok = new Set(among(w, p, all.map((c) => c.m), f).map((m) => m.s.id));
  return all.filter((c) => ok.has(c.m.s.id));
}

export function summary(w: World) {
  const xs = active(haim(w));
  const used = usedOf(w);
  return { n: xs.length, cats: new Set(xs.map((e) => tpl(svcOf(w, e.svc)).cat)).size, used, left: WALLET - used };
}

/** לפני ואחרי: לפני מהמדידה בכניסה, היום מהסל ומהנוכחות שדווחה */
export function journey(w: World) {
  const h = haim(w);
  const xs = active(h).map((e) => svcOf(w, e.svc));
  const at = h.meas[0];
  const was = (i: number) => (at ? ASK[i]!.o[at.a[i]!]! : "לא נמדד");
  const days = new Set(xs.flatMap((s) => s.days)).size;
  const moves = xs.filter((s) => isBody(tpl(s))).reduce((a, s) => a + s.days.length, 0);
  const came = h.enr.reduce((a, e) => a + e.att.filter((x) => x[1] === "came").length, 0);
  return [
    { name: "יציאה מהבית", before: `${was(0)} ימים בשבוע`, now: days ? `${days} ימים בשבוע` : "עוד לא" },
    { name: "פעילות גופנית", before: was(2), now: moves ? `${moves} פעמים בשבוע` : "עוד לא" },
    { name: "מפגשים בקבוצה", before: "אף אחד", now: came ? `${came} ב-${Math.round(w.day / 7)} שבועות` : "עוד לא התחילו" },
  ];
}

export function choose(w: World, svc: string): boolean {
  if (why(w, svcOf(w, svc))) return false;
  const n = active(haim(w)).length;
  apply(w, { t: "enroll", pid: HAIM, svc, role: "citizen" });
  return active(haim(w)).length > n;
}

/** מתחרטים לפני שמתחילים: הבחירה נמחקת כאילו לא נעשתה */
export function drop(w: World, eid: string) {
  const p = haim(w);
  const e = p.enr.find((x) => x.id === eid);
  if (!e) return;
  if (e.status === "active") svcOf(w, e.svc).taken--;
  p.enr = p.enr.filter((x) => x !== e);
  const name = nameOf(w, e.svc);
  for (let i = w.log.length - 1; i >= 0; i--)
    if (w.log[i]!.pid === p.id && w.log[i]!.role === "citizen" && w.log[i]!.text.includes(`ל${name}`)) { w.log.splice(i, 1); break; }
}

/** מה עוד חסר לפני שממשיכים. הסיפור צריך משהו שאפשר להפסיק להגיע אליו */
export function missing(w: World): string | null {
  const ks = active(haim(w)).map((e) => tpl(svcOf(w, e.svc)).kind).filter((k) => k !== "product");
  const out = ks.some((k) => k !== "home" && k !== "remote");
  if (ks.length >= 2 && out) return null;
  // אם אין שום פעילות שאפשר להוסיף, צריך קודם לפנות מקום
  if (active(haim(w)).length && !w.services.some((s) => s.nb === haim(w).nb && !s.status && tpl(s).kind !== "product" && !why(w, s))) return "אין מקום לעוד פעילות. להסיר משהו ולבחור אחרת";
  if (!ks.length) return "לבחור לפחות שתי פעילויות, אחת מהן מחוץ לבית";
  if (ks.length < 2) return out ? "עוד פעילות אחת" : "עוד פעילות אחת, מחוץ לבית";
  return "להוסיף פעילות אחת מחוץ לבית";
}

/** כמה שבועות קופצים קדימה: שבועיים, ועוד אם עדיין אין שני מפגשים שאפשר להחמיץ */
export const more = (w: World, done: number) => done < 2 || (done < 4 && !slipOf(w, haim(w)));

/** שבוע שלם לפי מה שנבחר: שירות אחד לכל מטרה, בלי התנגשויות, בתוך הסל, ובכמה שיותר ימים שונים.
 *  משאירים מרווח קטן בסל, כדי שאפשר יהיה להחליף שירות כשמשהו לא עובד. */
export function plan(w: World, p: Person, gs: GoalId[]): Service[] {
  const lists = gs.map((g) => {
    const xs = ranked(w, { ...p, goals: [g] }).filter((m) => !m.block && tpl(m.s).kind !== "product" && tpl(m.s).goals.includes(g) && !tpl(m.s).helps.includes("fall"));
    const own = xs.filter((m) => tpl(m.s).goals[0] === g);
    return (own.length ? own : xs).slice(0, 6).map((m, i) => ({ s: m.s, i }));
  });
  let best: Service[] = [];
  let top = -1e9;
  const walk = (k: number, pick: Service[], pts: number, rank: number) => {
    if (k === lists.length) {
      const v = pick.length * 100 + new Set(pick.flatMap((s) => s.days)).size * 6 - rank * 2;
      if (v > top) { top = v; best = pick; }
      return;
    }
    for (const { s, i } of lists[k]!) {
      const m = pts + perMonth(s);
      if (m > WALLET - 20 || pick.some((o) => o.tpl === s.tpl || (o.days.some((d) => s.days.includes(d)) && Math.abs(slot(o) - slot(s)) < 1.25))) continue;
      walk(k + 1, [...pick, s], m, rank + i);
    }
    walk(k + 1, pick, pts, rank);
  };
  walk(0, [], 0, 0);
  return best;
}

/** "לבחור בשבילי": מרוקנים, ובוחרים לפי plan. אם יצא פחות ממה שצריך, משלימים מהמדף */
export function forMe(w: World, goals: GoalId[]) {
  for (const e of [...active(haim(w))]) drop(w, e.id);
  for (const s of plan(w, haim(w), goals)) choose(w, s.id);
  for (const c of shelf(w, goals)) {
    if (!missing(w)) return;
    if (!c.on && tpl(c.m.s).kind !== "product") choose(w, c.m.s.id);
  }
}

export interface Idea { id: string; title: string; sub: string; proof?: string; fixes: Fix[]; s: Service }
/** שלוש הצעות לכל היותר, מתוך אותן אפשרויות שהמלווה רואה בתיק */
export function ideas(w: World, p: Person, b: BarrierId): Idea[] {
  const e = slipOf(w, p);
  if (!e) return [];
  const cur = svcOf(w, e.svc);
  const opts = options(w, p, e, [b]).filter((o) => o.s && o.fix.k === "swap");
  const out: Idea[] = [];
  const line = (o: Option) => o.sub;
  for (const o of opts.slice(0, 1)) {
    const pal = helpers(w, p, o.s!, [b, "alone"]).find((x) => x.fix.k === "buddy");
    out.push({ id: o.id, title: `${tpl(o.s!).name}${pal && pal.fix.k === "buddy" ? `, יחד עם ${pal.fix.buddy}` : ""}`, sub: line(o), proof: o.proof, s: o.s!, fixes: [o.fix, ...(pal ? [pal.fix] : [])] });
  }
  const bars = options(w, p, e, [b]).find((o) => o.s && tpl(o.s).key === "bars");
  for (const h of helpers(w, p, cur, [b, "alone"])) {
    if (out.length >= 3) break;
    if (h.fix.k === "buddy" && out.some((x) => x.id === "pal")) continue;
    if (h.fix.k === "remind" && b !== "digital" && out.length >= 2) continue;
    out.push({ id: h.fix.k === "buddy" ? "pal" : h.id, title: `להישאר ב${tpl(cur).short}. ${h.title}`, sub: h.sub, s: cur, fixes: [h.fix] });
  }
  if (bars && out.length < 3) out.push({ id: "bars", title: bars.title, sub: bars.sub, s: bars.s!, fixes: [bars.fix] });
  return out;
}
