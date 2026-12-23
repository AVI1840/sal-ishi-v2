// נתוני התרגול והסימולציה. בונה עולם בדוי עם היסטוריה, ומזיז בו את הזמן. רץ בבנייה, בבדיקות, במסלול המודרך ובכלי הבדיקה.
// המנוע לא מכיר את הקובץ הזה, ושום דבר מכאן לא נכנס לבנייה שמול השרת.
import { assignRoute, MINUTES, setCare, slipping, suggestStage } from "@sal-ishi/engine/care";
import { active, capOf, charge, check, compNow, full, hits, open, person, ptsOf, recorded, say, svcOf, tpl, trailing, util30 } from "@sal-ishi/engine/core";
import { DEFAULT_RULES, T } from "@sal-ishi/engine/data";
import { ranked } from "@sal-ishi/engine/match";
import { applyOps, DOC_IDS, gaps, payments, provOf } from "@sal-ishi/engine/ops";
import { reasonOf } from "@sal-ishi/engine/reason";
import { apply as rule, closeDay, deliver, end, help, log, mark, newEnr, openDay, openGroups, promote, solve } from "@sal-ishi/engine/rules";
import { flag } from "@sal-ishi/engine/triage";
import type { Action, BarrierId, DocId, Enrollment, GoalId, Intake, LogRow, Person, Policy, Provider, Role, Service, World } from "@sal-ishi/engine/types";
import { clamp, dm, hash, monthStart, rng, wd } from "@sal-ishi/engine/util";
import { sessions } from "@sal-ishi/engine/core";
import { COMP_NAMES, LETTERS, NAMES, NBS, PLAN, priceFor, providerFor } from "./data";

export const START = -140;
/** האדם והמלווה של המסלול המודרך */
export const HAIM = "pz-000";
export const RONIT = "pz-c0";
const STORY = { hero: HAIM, name: "רונית" };
const PLAIN = { hero: "", name: "נורית" };
let cast = STORY;
/** סיכוי לביטול מפגש מצד המפעיל */
type Odds = Service & { cancelP?: number };
/** במסלול המודרך הוא מגיע לכל מה שאין בו קושי פתוח */
type Told = World & { guided?: boolean };
/** מה שאפשר לעשות בעולם התרגול: כל פעולה של המנוע, וגם המסלול המודרך */
export type Play = Action | { t: "guide"; k: "start" | "slip" | "end" };

/** פעולה בעולם התרגול. זמן שעובר ממציא נוכחות, מדידות ואספקה, וכל השאר הוא המנוע עצמו */
export function apply(w: World, a: Play): void {
  if (a.t === "guide") return guide(w, a.k);
  if (a.t === "tick") return tick(w, a.days);
  rule(w, a);
  // קבוצה חדשה מקבלת מפעיל מתוך מפעילי התרגול
  if (a.t === "decide" && a.choice !== "later" && a.key.startsWith("open|")) { const s = w.services.at(-1)!; Object.assign(s, { provider: providerFor(s.tpl, s.nb), price: priceFor(s.tpl, s.nb) }); if (s.place === "עוד לא נקבע") s.place = PLAN.pz![0]![4]; }
}
function tick(w: World, days: number) {
  const agg = { day: w.day, sessions: 0, came: 0, points: 0, notes: [] as string[] };
  for (let i = 0; i < days; i++) {
    step(w);
    agg.sessions += w.last!.sessions;
    agg.came += w.last!.came;
    agg.points += w.last!.points;
    agg.notes.push(...w.last!.notes);
  }
  // אותה הודעה כמה פעמים בשבוע מוצגת פעם אחת, עם מספר
  const seen = new Map<string, number>();
  for (const n of agg.notes) seen.set(n, (seen.get(n) ?? 0) + 1);
  agg.notes = [...seen].map(([n, k]) => (k > 1 ? `${n} (${k} פעמים)` : n));
  w.last = agg;
}
const pick = <X,>(r: () => number, xs: readonly X[]) => xs[Math.floor(r() * xs.length)]!;

const PEN: Record<BarrierId, number> = { alone: 0.34, fall: 0.36, digital: 0.12, hours: 0.3, far: 0.27, shy: 0.28, mood: 0.26 };
/** סיכוי הגעה. זה המודל שמניע את נתוני ההדגמה, לא חיזוי על אדם אמיתי. */
export function chance(p: Person, s: Service, e: Enrollment): number {
  let x = 0.9;
  // מי שכבר רגיל להגיע לשירות הזה מושפע פחות מקושי חדש
  const l = e.att.slice(-6);
  const habit = l.length >= 5 && l.filter((a) => a[1] === "came").length >= 4 ? 0.35 : 1;
  for (const b of hits(p, s, e)) x -= PEN[b] * habit;
  if (!tpl(s).goals.some((g) => p.goals.includes(g))) x -= 0.12;
  if (e.buddy) x += 0.06;
  if (e.reminder) x += 0.04;
  if (trailing(e) >= 2) x *= 0.72;
  return clamp(x, 0.08, 0.97);
}
/** הרשמה. מה שהוזמן לפני יום הפתיחה כבר סופק */
function put(w: World, p: Person, s: Service, status: Enrollment["status"], by: Role, start = w.day, sel?: Enrollment["sel"]): Enrollment {
  const e = newEnr(w, p, s, status, by, start, sel);
  if (e.order !== undefined && w.day < 0) deliver(w, p, e);
  return e;
}

function makePeople(w: World) {
  const r = rng(20261222);
  for (const nb of NBS) {
    const used = new Set<string>(["חיים|כ"]);
    const comps = w.comps.filter((c) => c.nb === nb.id);
    const bank = nb.id === "bh" ? NAMES.ar : NAMES.he;
    for (let i = 0; i < nb.n; i++) {
      const g = r() < 0.36 ? "m" : "f";
      const level = (r() < 0.44 ? 1 : r() < 0.68 ? 2 : 3) as 1 | 2 | 3;
      const mob = level === 3 ? (r() < 0.3 ? "home" : r() < 0.6 ? "walker" : "walk") : level === 2 ? (r() < 0.38 ? "walker" : "walk") : r() < 0.1 ? "walker" : "walk";
      const goals: GoalId[] = [];
      const gw: GoalId[] = ["people", "people", "people", "move", "move", "move", "family", "calm", "learn", "create", "give"];
      while (goals.length < 3) {
        const x = pick(r, gw);
        if (!goals.includes(x)) goals.push(x);
      }
      const joined = Math.round(START + 4 + Math.pow(r(), 0.8) * 130);
      const bs: BarrierId[] = [];
      const cand: [BarrierId, number][] = [["alone", 0.33], ["fall", mob === "walk" ? 0.2 : 0.42], ["digital", 0.3], ["shy", 0.2], ["hours", 0.14], ["far", mob === "walk" ? 0.1 : 0.25], ["mood", 0.13]];
      for (const [b, p] of cand) if (bs.length < 3 && r() < p) bs.push(b);
      const age = Math.round(70 + level * 3 + r() * 14);
      let first = pick(r, bank[g]);
      let last = pick(r, LETTERS);
      while (used.has(`${first}|${last}`)) { first = pick(r, bank[g]); last = pick(r, LETTERS); }
      used.add(`${first}|${last}`);
      w.people.push({
        id: `${nb.id}-${String(i).padStart(3, "0")}`, first, last, g, age, level, nb: nb.id, comp: comps[i % comps.length]!.id,
        lang: nb.id === "bh" ? "ערבית" : r() < 0.2 ? "רוסית" : "עברית", mobility: mob, alone: r() < 0.55, morning: r() < 0.6, goals, barriers: bs.map((id) => ({ id, since: joined })),
        channel: r() < 0.58 ? "app" : "phone", joined, lastContact: joined, tries: 0, enr: [], led: [], dismissed: {}, share: r() < 0.6, meas: [],
      });
    }
  }
}

/** מה מלווה עושה ברקע כשהיא מטפלת בפנייה: פותרת קושי, מחליפה שירות או מוסיפה. */
function routine(w: World, p: Person, r: number) {
  const it = flag(w, p);
  if (!it) return;
  p.handled = w.day;
  p.lastContact = w.day;
  p.tries = 0;
  (p.calls ??= []).push(w.day);
  if (p.callback !== undefined) p.callback = undefined;
  const by = w.comps.find((c) => c.id === p.comp)?.name ?? "";
  // לא כל קשר נרשם בזמן אמת, ולכן הכיסוי מוצג ליד הדקות
  if (hash("wk", p.id, w.day) < 0.84) (p.work ??= []).push([w.day, it.r === "hospital" || p.tries > 2 ? "visit" : "call", MINUTES[Math.floor(hash("mn", p.id, w.day) * 4) + (p.level === 3 ? 1 : 0)]!]);
  if (it.r === "half" && (p.route?.id === "step" ? true : r < 0.3)) setCare(w, p, p.route?.id === "step" && slipping(w, { ...p, track: { k: "light", from: 0 } }) ? "full" : "light", p.route?.id === "step" ? "לפי מסלול הניסוי" : "לבקשת האדם", by);
  if (it.r === "wake") setCare(w, p, r < 0.8 ? "full" : "light", "השימוש ירד", by);
  if (it.r === "regress" || it.r === "stage") { stageNow(w, p, by); return; }
  if (it.r === "level3" || it.r === "review") p.rev = w.day;
  if (["hospital", "routine", "half", "level3", "review", "meal", "back"].includes(it.r)) return;
  const e = it.eid ? p.enr.find((x) => x.id === it.eid) : undefined;
  if (e && r < 0.55) {
    const s = svcOf(w, e.svc);
    const b = hits(p, s, e)[0];
    if (b === "alone") e.buddy = "שכנה";
    else if (b === "digital") e.reminder = true;
    else if (b === "fall" || b === "far" || b === "hours" || b === "shy") swapBest(w, p, e);
    else if (b) solve(p, b, w.day);
    else e.reminder = true;
    return;
  }
  if (e) swapBest(w, p, e);
  else addBest(w, p);
}
const stageNow = (w: World, p: Person, by: string) => { const n = suggestStage(w, p).n; (p.stages ??= []).push({ day: w.day, n, sug: n, by }); };
function addBest(w: World, p: Person, light = true) {
  const m = ranked(w, p, light).find((x) => x.block === null && tpl(x.s).kind !== "product");
  if (m) return put(w, p, m.s, "active", "companion", w.day + 1);
  return null;
}
function swapBest(w: World, p: Person, e: Enrollment) {
  end(w, e, "הוחלף");
  addBest(w, p);
}

/** מדידת כניסה ומדידה חוזרת. בסימולציה השינוי תלוי בכמה האדם הגיע בפועל, ולא כולם נמדדים. */
function measured(w: World, p: Person, k: number, lead: boolean) {
  const by = w.comps.find((c) => c.id === p.comp)!.name;
  const h = (x: string) => hash("ms", p.id, x);
  if (!p.meas.length && k === 2 + Math.floor(h("a") * 8) && h("b") < 0.95) {
    const low = (id: string, z: number) => Math.min(3, Math.floor(h(id) * z));
    p.meas.push({ day: w.day, by, a: [low("o", 3), low("p", 3), low("m", 2.6), Math.min(3, 4 - p.level - (h("f") < 0.4 ? 1 : 0)), low("l", 3.2), low("k", 2.7)] });
    return;
  }
  const last = p.meas[p.meas.length - 1];
  if (!last || w.day - last.day !== 90 + Math.floor(h("c") * 12) || h("d") > 0.86 || (lead && p.comp === RONIT)) return;
  let c = 0;
  let mv = 0;
  for (const e of p.enr) { const t = tpl(svcOf(w, e.svc)); for (const a of e.att) if (a[1] === "came" && a[0] > last.day) { c++; if (t.goals.includes("move")) mv++; } }
  const week = c / 13;
  const up = (x: number, id: string, pr: number, dn: number) => Math.max(0, Math.min(3, x + (h(`u${id}`) < pr ? 1 : 0) + (h(`v${id}`) < pr - 0.55 ? 1 : 0) - (h(`w${id}`) < dn + 0.04 ? 1 : 0)));
  const s = Math.min(0.68, Math.max(0.08, week * 0.21 - 0.05));
  p.meas.push({ day: w.day, by, a: [up(last.a[0]!, "o", s, 0.14), up(last.a[1]!, "p", s, 0.12), up(last.a[2]!, "m", Math.min(0.9, (mv / 13) * 0.34), 0.12), up(last.a[3]!, "f", s * 0.16, 0.2), up(last.a[4]!, "l", s * 0.75, 0.16), up(last.a[5]!, "k", Math.min(0.8, s * 1.1), 0.08)], sat: Math.min(3, 1 + Math.floor(h("sat") * 1.3 + s * 2)) });
}

/** מעבד את יום w.day: מפגשים, נקודות, נשירה, עבודת המלוות. אחר כך עובר ליום הבא. */
function step(w: World) {
  const d = w.day;
  const lead = d >= 0;
  let ses = 0;
  let cameN = 0;
  let points = 0;
  const notes: string[] = [];
  const off = new Set<string>();
  const today = new Set<string>();
  for (const s of w.services)
    if (!s.status && s.opened <= d && s.days.includes(wd(d)) && !s.off?.includes(d)) {
      // חלק קטן מהמפעילים לא מדווחים בזמן. זה מה שמסך הניהול תופס
      if (d >= -6 && s.nb !== "pz" && hash("quiet", s.id, d) < 0.045) continue;
      today.add(s.id);
      ses++;
      if (hash("off", s.id, d) < ((s as Odds).cancelP ?? 0.015)) off.add(s.id);
    }
  for (const p of w.people) {
    if (p.joined > d) continue;
    const mine = p.comp === RONIT && lead;
    for (const e of p.enr) {
      if (e.status !== "active" || e.start > d || !today.has(e.svc)) continue;
      const la = e.att[e.att.length - 1];
      const done = la && la[0] >= d ? e.att.find((a) => a[0] === d) : undefined;
      const s = svcOf(w, e.svc);
      const t = tpl(s);
      if (p.hospital !== undefined && !done) continue;
      const k = done ? done[1] : off.has(e.svc) ? "provider" : (w as Told).guided && p.id === cast.hero ? "came" : hash("att3", p.id, e.svc, d) < chance(p, s, e) ? "came" : "missed";
      if (!done) e.att.push([d, k]);
      const pay = k === "came" || (k === "missed" && (t.kind === "single" || t.kind === "home"));
      if (pay && !(done && p.led.some((l) => l[0] === d && l[2] === e.id))) { charge(w, p, d, ptsOf(s), e.id); help(p, s, d, e.id); }
      if (k === "came") cameN++;
      if (pay) points += ptsOf(s);
      if (mine) {
        const txt = k === "came" ? `${say(p, "הגיע", "הגיעה")} ל${t.short}` : k === "missed" ? `${say(p, "לא הגיע", "לא הגיעה")} ל${t.short}` : k === "provider" ? `${t.short}: המפעיל ביטל. הנקודות חזרו.` : "";
        if (txt) {
          log(w, { role: "provider", who: s.provider, pid: p.id, kind: "event", text: txt });
          if (p.id === cast.hero) notes.push(`${p.first} ${txt}`);
        }
      }
      // החלטה רגילה להפסיק, לא קשורה לקושי
      if (e.status === "active" && p.id !== cast.hero && d - e.start > 20 && hash("quit", e.id, d) < 0.024) end(w, e, "בחר להפסיק");
      else if (trailing(e) >= 5) {
        end(w, e, "הפסיק להגיע");
        if (mine) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: `המקום ב${t.short} שוחרר אחרי חמישה מפגשים בלי הגעה` });
      }
    }
  }
  closeDay(w);
  // הזמנות מסופקות אחרי שלושה ימים, אם המפעיל לא אישר קודם
  for (const p of w.people) for (const e of p.enr) if (e.status === "active" && e.order !== undefined && d - e.order >= 3) deliver(w, p, e);
  // מפעיל שקיבל תזכורת מדווח למחרת
  for (const g of gaps(w, d - 7, d + 1)) if (w.ops.nag[g.key] !== undefined) {
    for (const p of w.people) for (const e of p.enr) if (e.svc === g.s.id && e.status === "active" && e.start <= g.day && p.hospital === undefined && !recorded(e, g.day)) mark(w, p, e, g.day, hash("att3", p.id, e.svc, g.day) < chance(p, g.s, e));
    delete w.ops.nag[g.key];
    notes.push(`${g.s.provider} דיווחו נוכחות באיחור`);
  }
  // מסמך שהתבקש מגיע אחרי יומיים
  for (const k of Object.keys(w.ops.nag)) if (k.startsWith("doc|") && d - w.ops.nag[k]! >= 2) {
    const [, id, doc] = k.split("|") as [string, string, DocId];
    const v = w.ops.prov.find((x) => x.id === id);
    if (v) { v.docs[doc] = d + 365; notes.push(`${v.name} שלחו מסמך מעודכן`); }
    delete w.ops.nag[k];
  }
  openDay(w);
  const n = w.day;
  // הצטרפות ובחירה ראשונה, אשפוזים, חזרה מאשפוז
  for (const p of w.people) {
    if (p.joined > n || !p.comp) continue;
    // אדם חדש אצל מלווה ברקע: שיחת היכרות תוך יומיים
    if (!p.goals.length) {
      if (p.comp !== RONIT && p.assigned !== undefined && n - p.assigned >= 1 + Math.floor(hash("hi", p.id) * 2)) { p.goals = ["people", "move", "calm"]; p.lastContact = n; }
      continue;
    }
    if (p.hospital !== undefined && n - p.hospital > 9) {
      p.hospital = undefined;
      if (p.comp === RONIT && lead) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: "חזרה מאשפוז. המפגשים הופעלו מחדש." });
    } else if (p.hospital === undefined && p.id !== cast.hero && hash("hosp", p.id, n) < 0.0005 * p.level) {
      p.hospital = n;
      if (p.comp === RONIT && lead) log(w, { role: "system", who: "קופת חולים", pid: p.id, kind: "event", text: "דווח אשפוז. המפגשים הוקפאו." });
    }
    if (p.id === cast.hero) continue;
    const k = n - p.joined;
    measured(w, p, k, lead);
    // עדכון שלב ברבעון, בצוות הרקע. אצל רונית מהיום והלאה המשתמש מעדכן
    if (k > 0 && (k - 24 - Math.floor(hash("sg", p.id) * 9)) % 88 === 0 && hash("sh", p.id, k) < 0.9 && !(lead && p.comp === RONIT) && p.track?.k !== "pause") stageNow(w, p, w.comps.find((c) => c.id === p.comp)!.name);
    if (k === 3 + Math.floor(hash("f1", p.id) * 9)) addBest(w, p, true);
    if (k === 9 + Math.floor(hash("f2", p.id) * 14)) addBest(w, p, true);
    if (k === 30 + Math.floor(hash("f3", p.id) * 25) && hash("w3", p.id) < 0.72) addBest(w, p, true);
    if (k === 20 && open(p).includes("fall") && hash("pr", p.id) < 0.35) {
      const s = w.services.find((x) => x.nb === p.nb && x.tpl === "bars");
      if (s && !check(w, p, s)) put(w, p, s, "active", "companion");
    }
    // מי שמחפש שירות מלא נכנס להמתנה
    if (k === 26 && open(p).includes("fall") && p.mobility !== "home") {
      const s = w.services.find((x) => x.nb === p.nb && x.tpl === "balance");
      if (s && s.taken >= capOf(s) && hash("wt", p.id) < 0.42) put(w, p, s, "wait", "companion");
    }
  }
  // עבודת המלוות: שמונה פניות ביום למלווה, לפי אותו סדר שרונית רואה
  if (wd(n) < 5) {
    const crew = new Map<string, Person[]>();
    for (const p of w.people) if (p.joined <= n) { const c = compNow(w, p); (crew.get(c) ?? crew.set(c, []).get(c)!).push(p); }
    for (const c of w.comps) {
      if (c.id === RONIT && n > -3) {
        if (n > 0) for (const p of w.people) if (compNow(w, p) === c.id && p.id !== cast.hero) { const it = flag(w, p); if (it && it.r !== "measure" && it.r !== "new" && n - it.due > 3) { routine(w, p, hash("rt", p.id, n)); log(w, { role: "companion", who: c.name, pid: p.id, kind: "act", text: "שיחה בשגרה, הפנייה נסגרה" }); } }
        continue;
      }
      let k = 0;
      for (const p of crew.get(c.id) ?? []) {
        if (k >= 6) break;
        const it = flag(w, p);
        if (!it || it.r === "measure") continue;
        k++;
        if (hash("rt", p.id, n) < 0.6) routine(w, p, hash("rk", p.id, n));
      }
    }
    promote(w, (p) => p.id === cast.hero);
  }
  // קבוצות שאושרו ונפתחות היום
  openGroups(w, {
    first: cast.hero, ask: (p) => p.id === cast.hero, note: (s) => notes.push(`נפתחה קבוצה חדשה ב${w.nbs.find((x) => x.id === s.nb)!.name}: ${tpl(s).short}`),
    // בקשות שנרשמו כ"ביקשו ואין"
    fill: (s, got) => {
      const key = `${s.nb}|${s.tpl}`;
      for (const p of w.people) {
        if (got >= Math.min(tpl(s).cap, 9) || p.nb !== s.nb || p.id === cast.hero) continue;
        if (!tpl(s).goals.some((g) => p.goals.includes(g)) || hits(p, s).length || check(w, p, s)) continue;
        put(w, p, s, "active", "state", n);
        got++;
      }
      w.asked[key] = Math.max(0, w.asked[key]! - got);
      return got;
    },
  });
  for (const x of w.decisions) {
    if (x.metric === "caseload" && x.day + 14 === n && x.nb) {
      const id = `${x.nb}-c${w.comps.filter((c) => c.nb === x.nb).length}`;
      w.comps.push({ id, name: "תהל", nb: x.nb });
      const cs = w.comps.filter((c) => c.nb === x.nb);
      w.people.filter((p) => p.nb === x.nb).forEach((p, i) => (p.comp = cs[i % cs.length]!.id));
      log(w, { role: "system", who: "מערכת", kind: "event", text: `מלווה נוספת התחילה לעבוד ב${w.nbs.find((y) => y.id === x.nb)!.name}` });
    }
    if (x.metric === "cancel" && x.day + 7 === n && x.nb) for (const s of w.services) if (s.nb === x.nb && ((s as Odds).cancelP ?? 0) > 0.1) (s as Odds).cancelP = 0.03;
  }
  w.last = { day: d, sessions: ses, came: cameN, points, notes };
}

/** עולם התרגול ביום הפתיחה. story: עם האדם והמלווה של המסלול המודרך. בלעדיו כולם אנשי תרגול רגילים */
export function create(policy?: Partial<Policy>, { story = true } = {}): World {
  const old = cast;
  cast = story ? STORY : PLAIN;
  try { return make(policy); } finally { cast = old; }
}
function make(policy?: Partial<Policy>): World {
  const w: World = {
    day: START, nbs: structuredClone(NBS), ops: { prov: [], pay: {}, batches: [], nag: {} }, comps: [], services: [], people: [], log: [], rules: structuredClone(DEFAULT_RULES), decisions: [], asked: {}, last: null, seq: 0,
  };
  Object.assign(w.rules.policy, policy);
  for (const nb of NBS) COMP_NAMES[nb.id]!.forEach((name, i) => w.comps.push({ id: `${nb.id}-c${i}`, name: `${nb.id}-c${i}` === RONIT ? cast.name : name, nb: nb.id, from: START }));
  for (const nb of NBS)
    PLAN[nb.id]!.forEach(([key, days, hour, walk, place], i) => {
      w.services.push({ id: `${nb.id}-s${i}`, tpl: key, nb: nb.id, days, hour, walk, place, provider: providerFor(key, nb.id), price: priceFor(key, nb.id), opened: START, ...(nb.id === "bv" && key === "club" ? { cancelP: 0.24 } : {}), taken: 0 } as Service);
    });
  makePeople(w);
  const h = w.people.find((p) => p.id === cast.hero);
  if (h) Object.assign(h, { first: "חיים", last: "כ", g: "m", age: 78, level: 1, lang: "עברית", mobility: "walk", alone: true, morning: true, goals: ["people", "move", "family"], barriers: [], channel: "app", joined: -44, lastContact: -44, limit: { st: "none", day: -44, by: cast.name }, share: true, family: { name: "מיכל", rel: "הבת", on: true }, meas: [{ day: -44, by: cast.name, a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
  // בנתוני ההדגמה כולם שויכו ביום ההצטרפות
  if (w.rules.policy.stepShare !== null) for (const p of w.people) { w.day = p.joined; assignRoute(w, p); }
  w.day = START;
  while (w.day < 0) step(w);
  seedHaim(w, h);
  // מגוון פניות בתיק של רונית
  const mine = w.people.filter((p) => p.comp === RONIT && p.id !== cast.hero && p.hospital === undefined);
  const calm = mine.filter((p) => !flag(w, p));
  if (calm[1]) calm[1].callback = -1;
  if (calm[3]) Object.assign(calm[3], { joined: -181, handled: undefined, ...(w.rules.policy.stepShare !== null ? { route: { id: "full", day: -181 } } : {}) });
  if (calm[5]) Object.assign(calm[5], { joined: -15, meas: [], enr: [], led: [], handled: undefined, lastContact: -15 });
  if (calm[7]) calm[7].hospital = -1;
  // בקשות לשירות שאין בשכונה
  for (const nb of NBS)
    for (const key of ["talkgrp", "phone1", "phoneg", "choir", "chair", "balance", "memory", "give"]) {
      if (w.services.some((s) => s.nb === nb.id && s.tpl === key)) continue;
      const t = T[key]!;
      const n = w.people.filter((p) => p.nb === nb.id && p.mobility !== "home" && (open(p).some((b) => t.helps.includes(b)) || p.goals[0] && t.goals[0] === p.goals[0]) && hash("ask", p.id, key) < 0.3).length;
      if (n) w.asked[`${nb.id}|${key}`] = n;
    }
  w.log = w.log.filter((l) => (!!cast.hero && l.pid === cast.hero));
  if (h) haimLog(w, h);
  seedOps(w);
  seedIntake(w);
  seedPolicy(w);
  seedCare(w);
  return w;
}

/** מצב פתיחה של בקשות, הנחות, הצעות מהשטח ותקציב קהילה, בנתוני ההדגמה */
function seedPolicy(w: World) {
  const day = w.day;
  const calm = w.people.filter((p) => p.nb === "pz" && p.id !== cast.hero && !flag(w, p) && p.joined < -60);
  const by = (c: string, i: number) => calm.filter((p) => p.comp === c)[i];
  const go = (d: number, a: Action) => { w.day = d; rule(w, a); };
  const [a, b, c, e] = [by("pz-c1", 0), by("pz-c2", 1), by(RONIT, 2), by("pz-c1", 3)];
  if (a) go(-3, { t: "disc", pid: a.id, pct: 25, why: "מקבלת הבטחת הכנסה" });
  if (b) go(-2, { t: "disc", pid: b.id, pct: 50, why: "מוכרת ברווחה" });
  if (c && w.rules.policy.contrib !== null) go(-6, { t: "contrib", pid: c.id, what: "led" });
  if (e) go(-1, { t: "review", pid: e.id, res: "pause", why: "נסיעה ארוכה לבן בחו״ל" });
  go(-9, { t: "suggest", nb: "rm", name: "חוג תנועה של שרה", tpl: "balance", note: "מדריכה מוסמכת מהשכונה, מקום ל-12" });
  go(-4, { t: "suggest", nb: "bh", name: "גינה קהילתית", tpl: "new", note: "שתילה יחד פעם בשבוע, ליד המרכז הקהילתי" });
  go(-8, { t: "comm", nb: "pz", sum: 640, what: "מפגש שכונתי, 32 משתתפים" });
  w.day = day;
  w.log = w.log.filter((l) => l.pid === undefined || (!!cast.hero && l.pid === cast.hero) || w.people.find((p) => p.id === l.pid)?.comp === RONIT);
}

/** שלושה אנשים ותיקים אצל רונית: ירידה בליווי מצומצם, מועד מעבר לפי המסלול, וסימן לנסיגה */
function seedCare(w: World) {
  const day = w.day;
  const free = w.people.filter((p) => p.comp === RONIT && p.id !== cast.hero && !flag(w, p) && p.level < 3 && p.joined < -90 && p.meas.length > 0 && p.enr.some((e) => e.status === "active" && e.att.length > 9));
  const at = (d: number, f: () => void) => { w.day = d; f(); };
  const older = (p: Person, n: number) => {
    // הרבעון הראשון משוכפל אחורה באותם ימים בשבוע, כדי שהרצף על ציר הזמן יהיה מלא
    for (let i = 0; i < n; i++) {
      for (const e of p.enr) if (e.att.length && tpl(svcOf(w, e.svc)).kind !== "product") { const x = e.att.filter((a) => a[0] < e.att[0]![0] + 91); e.att = [...x.map((a): (typeof x)[number] => [a[0] - 91, a[1]]), ...e.att]; e.start -= 91; p.led.push(...p.led.filter((l) => l[2] === e.id && l[0] < x[0]![0] + 91 && l[0] >= x[0]![0]).map((l): typeof l => [l[0] - 91, l[1], l[2]])); }
      p.joined -= 91;
    }
    p.led.sort((x, y) => x[0] - y[0]);
    p.meas[0]!.day = p.joined + 3;
    p.stages = [];
    p.calls = [p.joined + 2, ...(p.calls ?? [])];
    for (const [k, s] of [[30, 2], [118, 3], [206, 4]] as const) if (p.joined + k < -20) p.stages.push({ day: p.joined + k, n: s, sug: s, by: cast.name });
  };
  const [a, b] = free;
  const c = free.slice(2).filter((p) => suggestStage(w, p).n >= 3).sort((x, y) => util30(w, y) - util30(w, x))[0];
  const drop = (p: Person, from: number, r: number) => { for (const e of p.enr) e.att = e.att.map((x) => (x[0] >= from && x[1] === "came" && hash("dr", p.id, x[0]) < r ? [x[0], "cancelled"] : x)); const ok = new Set(p.enr.flatMap((e) => e.att.filter((x) => x[1] === "came").map((x) => `${x[0]}|${e.id}`))); p.led = p.led.filter((l) => l[0] < from || ok.has(`${l[0]}|${l[2]}`)); };
  if (a) {
    older(a, 2);
    at(-74, () => setCare(w, a, "light", "לבקשת האדם. שגרה קבועה כבר שלושה חודשים", cast.name));
    drop(a, -31, 0.72);
    Object.assign(a, { handled: -50, lastContact: -50, rev: -74 });
  }
  if (b) {
    older(b, 1);
    Object.assign(b, { joined: -181, handled: -20, lastContact: -20 });
    b.meas[0]!.day = -178;
    if (w.rules.policy.stepShare !== null) b.route = { id: "step", day: -181 };
  }
  if (c) {
    older(c, 2);
    if (c.route) c.route.id = "full";
    c.stages = [{ day: c.joined + 30, n: 2, sug: 2, by: cast.name }, { day: -60, n: 4, sug: 3, by: cast.name, note: "שגרה קבועה, בלי עזרה" }];
    c.barriers = [...c.barriers.map((x) => ({ ...x, solved: x.solved ?? -90 })), { id: "mood", since: -12 }];
    c.meas.push({ ...structuredClone(c.meas[0]!), day: c.joined + 95, sat: 2 });
    Object.assign(c, { handled: -30, lastContact: -30 });
  }
  w.day = day;
}

/** ששה אנשים שנקלטו אתמול ועוד לא שובצו, ושכונה אחת באמצע הקמה */
function seedIntake(w: World) {
  const r = rng(77);
  const mk = (nb: string, i: number): Intake => {
    const g = r() < 0.4 ? "m" : "f";
    return { ext: `P-${nb}-${100 + i}`, first: pick(r, NAMES.he[g]), last: pick(r, LETTERS), g, age: 74 + Math.floor(r() * 14), level: (1 + Math.floor(r() * 3)) as 1 | 2 | 3, lang: r() < 0.25 ? "רוסית" : "עברית", phone: `050-555-0${String(100 + i).slice(-3)}`, alone: r() < 0.5, mobility: r() < 0.3 ? "walker" : "walk" };
  };
  const day = w.day;
  w.day = -1;
  applyOps(w, { t: "import", nb: "tm", file: "זכאות 21.12", bad: 1, rows: Array.from({ length: 6 }, (_, i) => mk("tm", i)) });
  w.day = -34;
  applyOps(w, { t: "nbadd", name: "גילה", n: 180, opens: 27, lang: "עברית", copy: "tm" });
  const nb = w.nbs[w.nbs.length - 1]!;
  nb.setup!.checks = { deal: -30, privacy: -18 };
  applyOps(w, { t: "compadd", nb: nb.id, name: "אורלי" });
  applyOps(w, { t: "compadd", nb: nb.id, name: "דינה" });
  w.day = day;
}

const find = (w: World, key: string, i = 0) => w.services.filter((s) => s.nb === "pz" && s.tpl === key)[i]!;

function seedHaim(w: World, h?: Person) {
  if (h) seedOwn(w, h);
  seedWait(w);
  if (!h) return;
  const bal = find(w, "balance");
  h.led.sort((a, b) => a[0] - b[0]);
  h.enr.push({ id: `e${++w.seq}`, svc: bal.id, start: -16, status: "wait", by: "citizen", sel: { ...reasonOf(w, h, bal, "self"), day: -16 }, att: [] });
}
function seedOwn(w: World, h: Person) {
  h.enr = [];
  h.led = [];
  h.barriers = [{ id: "digital", since: -44 }];
  const own = (s: Service, start: number, miss: number[]) => {
    s.taken++;
    const e: Enrollment = { id: `e${++w.seq}`, svc: s.id, start, status: "active", by: "companion", sel: { ...reasonOf(w, h, s, "comp"), day: start }, att: [] };
    for (let d = start; d < 0; d++)
      if (s.days.includes(wd(d))) {
        const k = miss.includes(d) ? "missed" : "came";
        e.att.push([d, k]);
        if (k === "came") h.led.push([d, ptsOf(s), e.id]);
      }
    h.enr.push(e);
    return e;
  };
  own(find(w, "club"), -37, [-20]);
  own(find(w, "gym"), -26, [-12, -8, -5, -1]);
}
function seedWait(w: World) {
  const bal = find(w, "balance");
  // הקבוצה מלאה ויש המתנה
  const wait = w.people.filter((p) => p.nb === "pz" && p.id !== cast.hero && p.mobility !== "home" && !p.enr.some((e) => e.svc === bal.id && e.status !== "ended") && p.goals.includes("move"));
  let i = 0;
  while (bal.taken < tpl(bal).cap && i < wait.length) { const p = wait[i++]!; if (!check(w, p, bal)) put(w, p, bal, "active", "companion", -30); }
  const waiting = () => w.people.reduce((a, p) => a + p.enr.filter((e) => e.svc === bal.id && e.status === "wait").length, 0);
  while (waiting() < 8 && i < wait.length) put(w, wait[i++]!, bal, "wait", "companion", -4 - i);
  // בהתעמלות בישיבה התפנו השבוע שלושה מקומות
  const chair = find(w, "chair");
  for (const p of w.people) for (const e of p.enr) if (chair.taken > tpl(chair).cap - 3 && e.svc === chair.id && e.status === "active" && p.comp !== RONIT) { end(w, e, "בחר להפסיק"); e.end = -1; }
}

function haimLog(w: World, h: Person) {
  const c = h.enr[0]!;
  const g = h.enr[1]!;
  const rows: LogRow[] = [
    { day: -44, role: "companion", who: cast.name, pid: h.id, kind: "act", text: "שיחת היכרות בבית. חשוב לו: לפגוש אנשים, לזוז בביטחון, לדבר עם הנכדים. מתקשה עם הטלפון." },
    { day: -38, role: "companion", who: cast.name, pid: h.id, kind: "act", text: "נבנה סל ראשון: מועדון חברתי. חיים אישר." },
    { day: -27, role: "companion", who: cast.name, pid: h.id, kind: "act", text: "נוספה התעמלות מותאמת בפארק. חיים אישר." },
    { day: -16, role: "citizen", who: full(h), pid: h.id, kind: "act", text: "נכנס להמתנה לשיווי משקל ומניעת נפילות. הקבוצה מלאה." },
  ];
  for (const e of [c, g]) for (const [d, k] of e.att) if (d > -16) rows.push({ day: d, role: "provider", who: svcOf(w, e.svc).provider, pid: h.id, kind: "event", text: `${k === "came" ? "הגיע" : "לא הגיע"} ל${tpl(svcOf(w, e.svc)).short}` });
  h.lastContact = -27;
  w.log = rows.sort((a, b) => a.day - b.day);
}

function guide(w: World, k: "start" | "slip" | "end") {
  const h = person(w, HAIM);
  if (k === "end") {
    (w as Told).guided = false;
    return;
  }
  if (k === "start") {
    for (const e of h.enr) if (e.status === "active") svcOf(w, e.svc).taken--;
    Object.assign(h, { enr: [], led: [], goals: [], barriers: [{ id: "digital", since: w.day }], joined: w.day, lastContact: w.day, handled: undefined, dismissed: {}, meas: [{ day: w.day, by: cast.name, a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
    w.log = w.log.filter((l) => l.pid !== cast.hero);
    (w as Told).guided = true;
    // במסלול המודרך כל בחירה אפשרית: בכל שירות בשכונה, חוץ מזה שיש אליו תור, יש לפחות מקום אחד
    for (const s of w.services) {
      if (s.nb !== h.nb || s.tpl === "balance" || s.taken < tpl(s).cap) continue;
      for (const p of w.people) { const e = p.id !== cast.hero && p.enr.find((x) => x.svc === s.id && x.status === "active"); if (e) { end(w, e, "סיום טבעי"); break; } }
    }
    log(w, { role: "companion", who: cast.name, pid: HAIM, kind: "act", text: "חיים הצטרף לתוכנית" });
    return;
  }
  // הקושי פוגש את השירות שהכי תלוי בו: שני המפגשים האחרונים הופכים לאי הגעה
  const e = slipOf(w, h);
  if (!e) return;
  for (const a of e.att.slice(-2)) {
    a[1] = "missed";
    h.led = h.led.filter((l) => !(l[0] === a[0] && l[2] === e.id));
  }
  log(w, { role: "system", who: "מערכת", pid: HAIM, kind: "event", text: `שני מפגשים בלי הגעה ל${tpl(svcOf(w, e.svc)).short}` });
}
export const slipOf = (w: World, h: Person) => {
  const xs = active(h).filter((e) => e.att.length >= 2 && !["home", "remote", "product"].includes(tpl(svcOf(w, e.svc)).kind));
  for (const k of ["gym", "walk", "club", "choir", "give"]) { const e = xs.find((x) => svcOf(w, x.svc).tpl === k); if (e) return e; }
  return xs[0];
};

/** מצב פתיחה של התפעול בנתוני ההדגמה */
function seedOps(w: World) {
  const names = [...new Set(w.services.map((s) => s.provider))];
  w.ops.prov = names.map((name, i) => {
    const docs: Provider["docs"] = {};
    for (const d of DOC_IDS) docs[d] = 60 + Math.floor(hash("doc", name, d) * 260);
    return { id: `v${i}`, name, docs };
  });
  const set = (name: string, d: DocId, u?: number) => { const p = provOf(w, name); if (p) { if (u === undefined) delete p.docs[d]; else p.docs[d] = u; } };
  set("יד לשכן", "insurance", -2);
  set("קול בשישים", "agreement", 9);
  set("מנוע חשיבה", "staff", 21);
  const pm = monthStart(-1 - 21);
  // בנובמבר נשאר מפגש אחד בלי דיווח, ולכן התשלום של המפעיל הזה תקוע
  const g = w.services.find((s) => s.nb === "bh" && s.tpl === "gym")!;
  const gd = sessions(g, pm + 14, pm + 21)[0]!;
  for (const p of w.people) for (const e of p.enr) if (e.svc === g.id) { e.att = e.att.filter((a) => a[0] !== gd); p.led = p.led.filter((l) => !(l[0] === gd && l[2] === e.id)); }
  for (const r of payments(w, pm)) if (hash("paid", r.prov) < 0.6 && !r.gaps) w.ops.pay[`${pm}|${r.prov}`] = { sum: r.sum, day: -12, by: "ניהול" };
}
