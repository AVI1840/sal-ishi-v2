// מנוע ההתאמה: חמש שכבות עם משקלות גלויים, סינון קשיח לפני הדירוג, וסיבה לכל המלצה.
import { allTpl } from "./catalog";
import { prefs } from "./prefs";
import { BARRIERS, BASE, GOALS, TPL } from "./data";
import { check, hits, isOff, runs, say, svcOf, tpl, type Block, course } from "./core";
import type { BarrierId, Person, Service, World } from "./types";
import { pct } from "./util";

export interface Layer {
  id: "prevention" | "motivation" | "fit" | "social" | "proximity";
  name: string;
  score: number;
  weight: number;
  text: string;
}
export interface Match {
  s: Service;
  score: number;
  layers: Layer[];
  why: string;
  watch: BarrierId[];
  block: Block | null;
}

export interface Kept {
  n: number;
  kept: number;
}
/** כל ההתמדות במערכת, לשליחה מהשרת במקום התיקים עצמם */
export function keptAll(w: World): Record<string, Kept> {
  kept(w, "");
  return Object.fromEntries(cache!.m);
}
let cache: { w: World; day: number; m: Map<string, Kept> } | null = null;
/** התמדה: מתוך מי שהתחילו לפני שמונה שבועות ומעלה, כמה עדיין הגיעו אחרי שמונה שבועות. */
export function kept(w: World, key: string, b?: BarrierId | null): Kept {
  const sent = w.agg?.kept as Record<string, Kept> | undefined;
  if (sent) return sent[b ? `${key}|${b}` : key] ?? { n: 0, kept: 0 };
  if (!cache || cache.w !== w || cache.day !== w.day) {
    const m = new Map<string, Kept>();
    const add = (k: string, ok: boolean) => {
      const x = m.get(k) ?? { n: 0, kept: 0 };
      x.n++;
      if (ok) x.kept++;
      m.set(k, x);
    };
    const tplOf = new Map(w.services.map((s) => [s.id, s.tpl]));
    for (const p of w.people)
      for (const e of p.enr) {
        const c = course(p, e);
        if (e.moved || e.status === "wait" || e.status === "proposed" || c.start > w.day - 56 || !c.att.length) continue;
        const ok = c.att.some((a) => a[1] === "came" && a[0] >= c.start + 49 && a[0] <= c.start + 77);
        const t = tplOf.get(e.svc)!;
        add(t, ok);
        for (const x of p.barriers) add(`${t}|${x.id}`, ok);
      }
    cache = { w, day: w.day, m };
  }
  return cache.m.get(b ? `${key}|${b}` : key) ?? { n: 0, kept: 0 };
}

/** הציון: ממוצע חמשת השיקולים לפי המשקלות שלהם */
export const weigh = (layers: Layer[]) => layers.reduce((a, l) => a + l.score * l.weight, 0) / layers.reduce((a, l) => a + l.weight, 0);

export function match(w: World, p: Person, s: Service, light = false): Match {
  const t = tpl(s);
  const r = w.rules.weights;
  const bad = hits(p, s);
  const solves = t.helps.filter((b) => p.barriers.some((x) => x.id === b && x.solved === undefined));
  const gi = p.goals.findIndex((g) => t.goals.includes(g));
  const g = gi >= 0 ? p.goals[gi]! : null;
  const motivation = gi < 0 ? 0.15 : [1, 0.8, 0.65][gi] ?? 0.55;
  const pf = prefs(w, p, s);
  const sour = p.enr.some((e) => e.fb?.at(-1)?.[1] === 0 && svcOf(w, e.svc).tpl === s.tpl) ? 0.25 : 0;
  const fit = Math.max(0, Math.min(1, 0.85 - bad.length * 0.4 + solves.length * 0.25 + pf.add - sour));
  const home = ["home", "remote", "product"].includes(t.kind);
  const near = home ? 1 : Math.max(0.15, 1.15 - s.walk * 0.07);
  // גם מוצר יכול להיות שובר שצריך ללכת איתו: "לא יוצאים" נאמר רק כשבאמת לא יוצאים
  const stay = home && !s.walk;
  let social = 0.6;
  let st = "עוד אין מספיק ניסיון";
  if (!light && t.kind !== "product") {
    const main = p.barriers.find((b) => b.solved === undefined)?.id ?? null;
    const k = w.rules.learn && main ? kept(w, t.key, main) : kept(w, t.key);
    if (k.n >= 10) {
      social = k.kept / k.n;
      st = w.rules.learn && main ? `${pct(social)} התמידו מבין ${k.n} עם אותו קושי` : `${pct(social)} התמידו לפחות שמונה שבועות`;
    }
  }
  const layers: Layer[] = [
    { id: "prevention", name: "מניעת הידרדרות", score: t.prev, weight: r.prevention, text: t.prev >= 0.8 ? "תרומה גבוהה לשמירה על תפקוד" : t.prev >= 0.6 ? "תרומה בינונית לתפקוד" : "בעיקר איכות חיים וקשר" },
    { id: "motivation", name: "מה חשוב לאדם", score: motivation, weight: r.motivation, text: g ? `מתחבר ל"${GOALS[g].about}", עדיפות ${gi + 1}` : "לא קשור למטרות שנאמרו" },
    { id: "fit", name: "התאמה לקשיים", score: fit, weight: r.fit, text: [solves.length ? `עוזר עם: ${solves.map((b) => BARRIERS[b].about).join(", ")}` : bad.length ? `דורש פתרון: ${bad.map((b) => BARRIERS[b].about).join(", ")}` : pf.yes.length || pf.no.length || sour ? "" : "אין קושי ידוע", ...pf.yes.map((x) => x.replace(", כמו שביקשת", ", כמו שביקש")), ...pf.no, sour ? "בפעם הקודמת לא היה טוב" : ""].filter(Boolean).join(", ") },
    { id: "social", name: "ניסיון של אחרים", score: social, weight: r.social, text: st },
    { id: "proximity", name: "קרבה", score: near, weight: r.proximity, text: stay ? "מגיע הביתה" : `${s.walk} דקות הליכה` },
  ];
  const score = weigh(layers);
  const bits: string[] = [];
  if (g) bits.push(say(p, "אמרת שחשוב לך ", "אמרת שחשוב לך ") + GOALS[g].self);
  if (solves.includes("fall") && t.kind === "product") bits.push(t.key === "bars" ? "פחות סיכוי ליפול בבית" : "עזרה בלחיצה אחת, בבית ובחוץ");
  else if (solves.includes("fall")) bits.push("עובדים בו על יציבות, בקצב שלך");
  else if (solves.includes("shy")) bits.push("קבוצה קטנה, קל להכיר");
  else if (solves.includes("digital")) bits.push("לומדים לאט, על הטלפון שלך");
  else if (solves.includes("mood")) bits.push("יש שם מי שמקשיב");
  bits.push(...pf.yes.slice(0, 1).filter((x) => !bits.includes(x) && !(x === "קבוצה קטנה" && solves.includes("shy"))));
  if (stay) bits.push("לא צריך לצאת מהבית");
  else if (s.walk <= 7) bits.push(`${s.walk} דקות הליכה מהבית`);
  return { s, score, layers, why: bits.slice(0, 2).join(". ") + (bits.length ? "." : "אפשרות נוספת בשכונה."), watch: bad, block: check(w, p, s) };
}

/** כל ההתאמות בשכונה, מהגבוהה לנמוכה. מה שנדחה או כבר בסל לא חוזר. */
export function ranked(w: World, p: Person, light = false): Match[] {
  const have = new Set(p.enr.filter((e) => e.status !== "ended").map((e) => svcOf(w, e.svc).tpl));
  return w.services
    .filter((s) => s.nb === p.nb && runs(w, s) && !have.has(s.tpl) && !p.dismissed[s.tpl] && !p.dismissed[s.id])
    .map((s) => match(w, p, s, light))
    .filter((m) => m.block?.code !== "move" && m.block?.code !== "same" && m.block?.code !== "gate" && m.block?.code !== "safe")
    .sort((a, b) => b.score - a.score);
}
/** ההמלצות: הכי מתאים, אחד מכל תחום, ורק מה שאפשר להירשם אליו (או להמתין). */
export const recommend = (w: World, p: Person, n = 3): Match[] => (isOff(w, "match") ? [] : pickTop(ranked(w, p), n));
export function pickTop(rows: Match[], n: number): Match[] {
  const out: Match[] = [];
  const cats = new Set<string>();
  const types = new Set<string>();
  for (const m of rows) {
    const t = tpl(m.s);
    if (t.cat === "qol" || cats.has(t.cat) || types.has(t.key) || (m.block && m.block.code !== "full")) continue;
    cats.add(t.cat);
    types.add(t.key);
    out.push(m);
    if (out.length === n) break;
  }
  return out;
}
export const missingIn = (w: World, nb: string) => allTpl(w).filter((t) => BASE(t) && t.kind !== "product" && !w.services.some((s) => s.nb === nb && s.tpl === t.key));
