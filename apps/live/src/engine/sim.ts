// העולם: יצירה, התקדמות יום אחרי יום, והפעולות שמשנות אותו.
// הכול דטרמיניסטי: אותן פעולות באותו סדר נותנות תמיד אותה תוצאה.
import { BARRIERS, CATS, COMP_NAMES, DEFAULT_RULES, GOALS, GOAL_IDS, LETTERS, NAMES, NBS, PLAN, priceFor, providerFor, T } from "./data";
import { active, capOf, chance, charge, check, compNow, full, hits, lastCame, open, person, priceOf, ptsOf, recorded, relief, say, util30, svcOf, tpl, trailing } from "./core";
import { ranked, kept } from "./match";
import { flag, workdays } from "./triage";
import { applyOps, gaps, seedOps, spread } from "./ops";
import { assignRoute, MINUTES, setCare, slipping, suggestStage } from "./care";
import { applyPolicy, leaveProgram } from "./policy";
import { reasonOf } from "./reason";
import { applyFit, NOPE, OVER, refuse } from "./fit";
import type { Action, BarrierId, Enrollment, Fix, DocId, GoalId, Intake, LogRow, Person, Policy, Role, Service, World, Pick } from "./types";
import { dm, DOW, hash, rel, rng, wd } from "./util";

export const START = -140;
export const HAIM = "pz-000";
export const RONIT = "pz-c0";

const pick = <X,>(r: () => number, xs: readonly X[]) => xs[Math.floor(r() * xs.length)]!;

export function log(w: World, x: Omit<LogRow, "day">) {
  w.log.push({ day: w.day, ...x });
}
const actor = (w: World, role: Role, p?: Person): string =>
  role === "citizen" ? (p ? full(p) : "אזרח") : role === "companion" ? (w.comps.find((c) => c.id === (p?.comp ?? RONIT))?.name ?? "מלווה") : role === "state" ? "מטה התוכנית" : role === "ops" ? "ניהול" : "מפעיל";

function newEnr(w: World, p: Person, s: Service, status: Enrollment["status"], by: Role, start = w.day, sel?: Pick): Enrollment {
  const t = tpl(s);
  const e: Enrollment = { id: `${t.tier === "qol" ? "q" : "e"}${++w.seq}`, svc: s.id, start, status, by, sel: sel ?? reasonOf(w, p, s, by === "citizen" ? "self" : by === "state" ? "sys" : "comp"), att: [] };
  p.enr.push(e);
  if (status === "active") {
    s.taken++;
    if (t.kind === "product") {
      e.order = w.day;
      // עד תחילת ההדגמה הכול כבר סופק. מכאן והלאה המפעיל מאשר
      if (w.day < 0 && !w.real) deliver(w, p, e);
    }
  }
  return e;
}
/** המפעיל אישר אספקה: רק עכשיו יורדות נקודות, ורק עכשיו יש על מה לשלם */
export function deliver(w: World, p: Person, e: Enrollment) {
  const s = svcOf(w, e.svc);
  const t = tpl(s);
  e.order = undefined;
  p.led.push([w.day, ptsOf(s), e.id]);
  help(p, s, w.day, e.id);
  e.att.push([w.day, "came"]);
  if (t.every) end(w, e, "מומש");
  for (const b of p.barriers) if (t.helps.includes(b.id) && b.solved === undefined && t.key === "bars") b.solved = w.day;
}
/** ההנחה שאושרה לאדם נרשמת על תקציב הקהילה, כדי שהמפעיל יקבל את המחיר המלא */
function help(p: Person, s: Service, day: number, id: string) {
  const n = relief(p, s);
  if (n > 0) (p.sub ??= []).push([day, n, id]);
}
function end(w: World, e: Enrollment, why: string) {
  if (e.status === "active") svcOf(w, e.svc).taken--;
  e.status = "ended";
  e.end = w.day;
  e.why = why;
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
const solve = (p: Person, b: BarrierId, d: number) => {
  const x = p.barriers.find((y) => y.id === b);
  if (x && x.solved === undefined) x.solved = d;
};
function addBest(w: World, p: Person, light = true) {
  const m = ranked(w, p, light).find((x) => x.block === null && tpl(x.s).kind !== "product");
  if (m) return newEnr(w, p, m.s, "active", "companion", w.day + 1);
  return null;
}
function swapBest(w: World, p: Person, e: Enrollment) {
  end(w, e, "הוחלף");
  addBest(w, p);
}

/** רישום נוכחות אחת, עם החיוב שלה */
function mark(w: World, p: Person, e: Enrollment, day: number, ok: boolean) {
  const s = svcOf(w, e.svc);
  e.att.push([day, ok ? "came" : "missed"]);
  if (e.att.length > 1 && e.att[e.att.length - 2]![0] > day) e.att.sort((x, y) => x[0] - y[0]);
  if (!ok) return;
  charge(w, p, day, ptsOf(s), e.id);
  help(p, s, day, e.id);
  if (p.led.length > 1 && p.led[p.led.length - 2]![0] > day) p.led.sort((x, y) => x[0] - y[0]);
}

function promote(w: World) {
  const q = new Map<string, { p: Person; e: Enrollment }[]>();
  for (const p of w.people) for (const e of p.enr) if (e.status === "wait" && p.id !== HAIM) (q.get(e.svc) ?? q.set(e.svc, []).get(e.svc)!).push({ p, e });
  for (const [id, list] of q) {
    const s = svcOf(w, id);
    if (s.status) continue;
    const cap = capOf(s);
    if (s.taken >= cap) continue;
    list.sort((a, b) => a.e.start - b.e.start);
    for (const { p, e } of list) {
      if (s.taken >= cap) break;
      const c = check(w, p, s, e.id);
      if (c && c.code !== "full") continue;
      e.status = "active";
      e.start = w.day + 1;
      s.taken++;
    }
  }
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
  const sim = !w.real;
  let ses = 0;
  let cameN = 0;
  let points = 0;
  const notes: string[] = [];
  const off = new Set<string>();
  const today = new Set<string>();
  for (const s of w.services)
    if (sim && !s.status && s.opened <= d && s.days.includes(wd(d)) && !s.off?.includes(d)) {
      // חלק קטן מהמפעילים לא מדווחים בזמן. זה מה שמסך הניהול תופס
      if (d >= -6 && s.nb !== "pz" && hash("quiet", s.id, d) < 0.045) continue;
      today.add(s.id);
      ses++;
      if (hash("off", s.id, d) < s.cancelP) off.add(s.id);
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
      const k = done ? done[1] : off.has(e.svc) ? "provider" : w.guided && p.id === HAIM ? "came" : hash("att3", p.id, e.svc, d) < chance(p, s, e) ? "came" : "missed";
      if (!done) e.att.push([d, k]);
      const pay = k === "came" || (k === "missed" && (t.kind === "single" || t.kind === "home"));
      if (pay && !(done && p.led.some((l) => l[0] === d && l[2] === e.id))) { charge(w, p, d, ptsOf(s), e.id); help(p, s, d, e.id); }
      if (k === "came") cameN++;
      if (pay) points += ptsOf(s);
      if (mine) {
        const txt = k === "came" ? `${say(p, "הגיע", "הגיעה")} ל${t.short}` : k === "missed" ? `${say(p, "לא הגיע", "לא הגיעה")} ל${t.short}` : k === "provider" ? `${t.short}: המפעיל ביטל. הנקודות חזרו.` : "";
        if (txt) {
          log(w, { role: "provider", who: s.provider, pid: p.id, kind: "event", text: txt });
          if (p.id === HAIM) notes.push(`${p.first} ${txt}`);
        }
      }
      // החלטה רגילה להפסיק, לא קשורה לקושי
      if (e.status === "active" && p.id !== HAIM && d - e.start > 20 && hash("quit", e.id, d) < 0.024) end(w, e, "בחר להפסיק");
      else if (trailing(e) >= 5) {
        end(w, e, "הפסיק להגיע");
        if (mine) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: `המקום ב${t.short} שוחרר אחרי חמישה מפגשים בלי הגעה` });
      }
    }
  }
  // שירות מוגבל בזמן נסגר ביום שנקבע, והשהיה מסתיימת לבד
  for (const p of w.people) {
    for (const e of p.enr) if (e.status === "active" && e.until !== undefined && e.until <= d) end(w, e, "התקופה הסתיימה");
    if (p.track?.until !== undefined && p.track.until <= d) setCare(w, p, "full", "סוף ההשהיה", "מערכת");
  }
  if (sim) {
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
  }
  w.day = d + 1;
  const n = w.day;
  for (const c of w.comps) if (c.away && c.away.until < n) { c.away = undefined; log(w, { role: "system", who: "מערכת", kind: "event", text: `${c.name} חזרה לעבודה` }); }
  // הצטרפות ובחירה ראשונה, אשפוזים, חזרה מאשפוז
  if (sim) for (const p of w.people) {
    if (p.joined > n || !p.comp) continue;
    // אדם חדש אצל מלווה ברקע: שיחת היכרות תוך יומיים
    if (!p.goals.length) {
      if (p.comp !== RONIT && p.assigned !== undefined && n - p.assigned >= 1 + Math.floor(hash("hi", p.id) * 2)) { p.goals = ["people", "move", "calm"]; p.lastContact = n; }
      continue;
    }
    if (p.hospital !== undefined && n - p.hospital > 9) {
      p.hospital = undefined;
      if (p.comp === RONIT && lead) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: "חזרה מאשפוז. המפגשים הופעלו מחדש." });
    } else if (p.hospital === undefined && p.id !== HAIM && hash("hosp", p.id, n) < 0.0005 * p.level) {
      p.hospital = n;
      if (p.comp === RONIT && lead) log(w, { role: "system", who: "קופת חולים", pid: p.id, kind: "event", text: "דווח אשפוז. המפגשים הוקפאו." });
    }
    if (p.id === HAIM) continue;
    const k = n - p.joined;
    measured(w, p, k, lead);
    // עדכון שלב ברבעון, בצוות הרקע. אצל רונית מהיום והלאה המשתמש מעדכן
    if (k > 0 && (k - 24 - Math.floor(hash("sg", p.id) * 9)) % 88 === 0 && hash("sh", p.id, k) < 0.9 && !(lead && p.comp === RONIT) && p.track?.k !== "pause") stageNow(w, p, w.comps.find((c) => c.id === p.comp)!.name);
    if (k === 3 + Math.floor(hash("f1", p.id) * 9)) addBest(w, p, true);
    if (k === 9 + Math.floor(hash("f2", p.id) * 14)) addBest(w, p, true);
    if (k === 30 + Math.floor(hash("f3", p.id) * 25) && hash("w3", p.id) < 0.72) addBest(w, p, true);
    if (k === 20 && open(p).includes("fall") && hash("pr", p.id) < 0.35) {
      const s = w.services.find((x) => x.nb === p.nb && x.tpl === "bars");
      if (s && !check(w, p, s)) newEnr(w, p, s, "active", "companion");
    }
    // מי שמחפש שירות מלא נכנס להמתנה
    if (k === 26 && open(p).includes("fall") && p.mobility !== "home") {
      const s = w.services.find((x) => x.nb === p.nb && x.tpl === "balance");
      if (s && s.taken >= capOf(s) && hash("wt", p.id) < 0.42) newEnr(w, p, s, "wait", "companion");
    }
  }
  // עבודת המלוות: שמונה פניות ביום למלווה, לפי אותו סדר שרונית רואה
  if (wd(n) < 5) {
    if (sim) {
    const crew = new Map<string, Person[]>();
    for (const p of w.people) if (p.joined <= n) { const c = compNow(w, p); (crew.get(c) ?? crew.set(c, []).get(c)!).push(p); }
    for (const c of w.comps) {
      if (c.id === RONIT && n > -3) {
        if (n > 0) for (const p of w.people) if (compNow(w, p) === c.id && p.id !== HAIM) { const it = flag(w, p); if (it && it.r !== "measure" && it.r !== "new" && n - it.due > 3) { routine(w, p, hash("rt", p.id, n)); log(w, { role: "companion", who: c.name, pid: p.id, kind: "act", text: "שיחה בשגרה, הפנייה נסגרה" }); } }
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
    }
    promote(w);
  }
  // החלטות שהגיע מועדן
  for (const s of w.services)
    if (s.opened === n && s.id.includes("new")) {
      const q: { p: Person; e: Enrollment }[] = [];
      for (const p of w.people) if (p.nb === s.nb) for (const e of p.enr) if (e.status === "wait" && tpl(svcOf(w, e.svc)).key === s.tpl) q.push({ p, e });
      q.sort((a, b) => (a.p.id === HAIM ? -1 : b.p.id === HAIM ? 1 : a.e.start - b.e.start));
      let got = 0;
      for (const { p, e } of q) {
        if (s.taken >= capOf(s)) break;
        const c = check(w, p, s, e.id);
        if (c && c.code !== "same") continue;
        end(w, e, "נפתחה קבוצה חדשה");
        if (p.id === HAIM) {
          const x = newEnr(w, p, s, "proposed", "state", n, e.sel);
          x.note = "חיכית לשירות הזה, ונפתחה קבוצה נוספת.";
          log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: `נפתחה קבוצה נוספת של ${tpl(s).short}. נשלחה הצעה.` });
        } else newEnr(w, p, s, "active", "state", n, e.sel);
        got++;
      }
      // בקשות שנרשמו כ"ביקשו ואין"
      const key = `${s.nb}|${s.tpl}`;
      if (w.asked[key]) {
        for (const p of w.people) {
          if (got >= Math.min(tpl(s).cap, 9) || p.nb !== s.nb || p.id === HAIM) continue;
          if (!tpl(s).goals.some((g) => p.goals.includes(g)) || hits(p, s).length || check(w, p, s)) continue;
          newEnr(w, p, s, "active", "state", n);
          got++;
        }
        w.asked[key] = Math.max(0, w.asked[key]! - got);
      }
      log(w, { role: "system", who: "מערכת", kind: "event", text: `${tpl(s).name} נפתח ב${w.nbs.find((x) => x.id === s.nb)!.name}. ${got} נכנסו מההמתנה ומהבקשות.` });
      notes.push(`נפתחה קבוצה חדשה ב${w.nbs.find((x) => x.id === s.nb)!.name}: ${tpl(s).short}`);
    }
  for (const x of w.decisions) {
    if (x.metric === "caseload" && x.day + 14 === n && x.nb) {
      const id = `${x.nb}-c${w.comps.filter((c) => c.nb === x.nb).length}`;
      w.comps.push({ id, name: "תהל", nb: x.nb });
      const cs = w.comps.filter((c) => c.nb === x.nb);
      w.people.filter((p) => p.nb === x.nb).forEach((p, i) => (p.comp = cs[i % cs.length]!.id));
      log(w, { role: "system", who: "מערכת", kind: "event", text: `מלווה נוספת התחילה לעבוד ב${w.nbs.find((y) => y.id === x.nb)!.name}` });
    }
    if (x.metric === "cancel" && x.day + 7 === n && x.nb) for (const s of w.services) if (s.nb === x.nb && s.cancelP > 0.1) s.cancelP = 0.03;
  }
  w.last = { day: d, sessions: ses, came: cameN, points, notes };
}

export function create(policy?: Partial<Policy>): World {
  const w: World = {
    day: START, nbs: structuredClone(NBS), ops: { prov: [], pay: {}, batches: [], nag: {} }, comps: [], services: [], people: [], log: [], rules: structuredClone(DEFAULT_RULES), decisions: [], asked: {}, last: null, seq: 0,
  };
  Object.assign(w.rules.policy, policy);
  for (const nb of NBS) COMP_NAMES[nb.id]!.forEach((name, i) => w.comps.push({ id: `${nb.id}-c${i}`, name, nb: nb.id, from: START }));
  for (const nb of NBS)
    PLAN[nb.id]!.forEach(([key, days, hour, walk, place], i) => {
      w.services.push({ id: `${nb.id}-s${i}`, tpl: key, nb: nb.id, days, hour, walk, place, provider: providerFor(key, nb.id), price: priceFor(key, nb.id), opened: START, cancelP: nb.id === "bv" && key === "club" ? 0.24 : 0.015, taken: 0 });
    });
  makePeople(w);
  const h = w.people.find((p) => p.id === HAIM)!;
  Object.assign(h, { first: "חיים", last: "כ", g: "m", age: 78, level: 1, lang: "עברית", mobility: "walk", alone: true, morning: true, goals: ["people", "move", "family"], barriers: [], channel: "app", joined: -44, lastContact: -44, limit: { st: "none", day: -44, by: "רונית" }, share: true, family: { name: "מיכל", rel: "הבת", on: true }, meas: [{ day: -44, by: "רונית", a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
  // בנתוני ההדגמה כולם שויכו ביום ההצטרפות
  if (w.rules.policy.stepShare !== null) for (const p of w.people) { w.day = p.joined; assignRoute(w, p); }
  w.day = START;
  while (w.day < 0) step(w);
  seedHaim(w, h);
  // מגוון פניות בתיק של רונית
  const mine = w.people.filter((p) => p.comp === RONIT && p.id !== HAIM && p.hospital === undefined);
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
  w.log = w.log.filter((l) => l.pid === HAIM);
  haimLog(w, h);
  seedOps(w);
  seedIntake(w);
  seedPolicy(w);
  seedCare(w);
  return w;
}

/** מערכת ריקה, ליום הראשון בייצור: בלי אנשים, בלי שירותים ובלי סימולציה */
export const empty = (day: number): World => ({ day, nbs: [], comps: [], services: [], people: [], log: [], rules: structuredClone(DEFAULT_RULES), decisions: [], asked: {}, last: null, seq: 0, ops: { prov: [], pay: {}, batches: [], nag: {} }, real: true });

/** מצב פתיחה של בקשות, הנחות, הצעות מהשטח ותקציב קהילה, בנתוני ההדגמה */
function seedPolicy(w: World) {
  const day = w.day;
  const calm = w.people.filter((p) => p.nb === "pz" && p.id !== HAIM && !flag(w, p) && p.joined < -60);
  const by = (c: string, i: number) => calm.filter((p) => p.comp === c)[i];
  const go = (d: number, a: Action) => { w.day = d; apply(w, a); };
  const [a, b, c, e] = [by("pz-c1", 0), by("pz-c2", 1), by(RONIT, 2), by("pz-c1", 3)];
  if (a) go(-3, { t: "disc", pid: a.id, pct: 25, why: "מקבלת הבטחת הכנסה" });
  if (b) go(-2, { t: "disc", pid: b.id, pct: 50, why: "מוכרת ברווחה" });
  if (c && w.rules.policy.contrib !== null) go(-6, { t: "contrib", pid: c.id, what: "led" });
  if (e) go(-1, { t: "review", pid: e.id, res: "pause", why: "נסיעה ארוכה לבן בחו״ל" });
  go(-9, { t: "suggest", nb: "rm", name: "חוג תנועה של שרה", tpl: "balance", note: "מדריכה מוסמכת מהשכונה, מקום ל-12" });
  go(-4, { t: "suggest", nb: "bh", name: "גינה קהילתית", tpl: "new", note: "שתילה יחד פעם בשבוע, ליד המרכז הקהילתי" });
  go(-8, { t: "comm", nb: "pz", sum: 640, what: "מפגש שכונתי, 32 משתתפים" });
  w.day = day;
  w.log = w.log.filter((l) => l.pid === undefined || l.pid === HAIM || w.people.find((p) => p.id === l.pid)?.comp === RONIT);
}

/** שלושה אנשים ותיקים אצל רונית: ירידה בליווי מצומצם, מועד מעבר לפי המסלול, וסימן לנסיגה */
function seedCare(w: World) {
  const day = w.day;
  const free = w.people.filter((p) => p.comp === RONIT && p.id !== HAIM && !flag(w, p) && p.level < 3 && p.joined < -90 && p.meas.length > 0 && p.enr.some((e) => e.status === "active" && e.att.length > 9));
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
    for (const [k, s] of [[30, 2], [118, 3], [206, 4]] as const) if (p.joined + k < -20) p.stages.push({ day: p.joined + k, n: s, sug: s, by: "רונית" });
  };
  const [a, b] = free;
  const c = free.slice(2).filter((p) => suggestStage(w, p).n >= 3).sort((x, y) => util30(w, y) - util30(w, x))[0];
  const drop = (p: Person, from: number, r: number) => { for (const e of p.enr) e.att = e.att.map((x) => (x[0] >= from && x[1] === "came" && hash("dr", p.id, x[0]) < r ? [x[0], "cancelled"] : x)); const ok = new Set(p.enr.flatMap((e) => e.att.filter((x) => x[1] === "came").map((x) => `${x[0]}|${e.id}`))); p.led = p.led.filter((l) => l[0] < from || ok.has(`${l[0]}|${l[2]}`)); };
  if (a) {
    older(a, 2);
    at(-74, () => setCare(w, a, "light", "לבקשת האדם. שגרה קבועה כבר שלושה חודשים", "רונית"));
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
    c.stages = [{ day: c.joined + 30, n: 2, sug: 2, by: "רונית" }, { day: -60, n: 4, sug: 3, by: "רונית", note: "שגרה קבועה, בלי עזרה" }];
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

function seedHaim(w: World, h: Person) {
  h.enr = [];
  h.led = [];
  h.barriers = [{ id: "digital", since: -44 }];
  const put = (s: Service, start: number, miss: number[]) => {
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
  put(find(w, "club"), -37, [-20]);
  const gym = put(find(w, "gym"), -26, [-12, -8, -5, -1]);
  void gym;
  const bal = find(w, "balance");
  // הקבוצה מלאה ויש המתנה
  const wait = w.people.filter((p) => p.nb === "pz" && p.id !== HAIM && p.mobility !== "home" && !p.enr.some((e) => e.svc === bal.id && e.status !== "ended") && p.goals.includes("move"));
  let i = 0;
  while (bal.taken < tpl(bal).cap && i < wait.length) { const p = wait[i++]!; if (!check(w, p, bal)) newEnr(w, p, bal, "active", "companion", -30); }
  const waiting = () => w.people.reduce((a, p) => a + p.enr.filter((e) => e.svc === bal.id && e.status === "wait").length, 0);
  while (waiting() < 8 && i < wait.length) newEnr(w, wait[i++]!, bal, "wait", "companion", -4 - i);
  // בהתעמלות בישיבה התפנו השבוע שלושה מקומות
  const chair = find(w, "chair");
  for (const p of w.people) for (const e of p.enr) if (chair.taken > tpl(chair).cap - 3 && e.svc === chair.id && e.status === "active" && p.comp !== RONIT) { end(w, e, "בחר להפסיק"); e.end = -1; }
  h.led.sort((a, b) => a[0] - b[0]);
  h.enr.push({ id: `e${++w.seq}`, svc: bal.id, start: -16, status: "wait", by: "citizen", sel: { ...reasonOf(w, h, bal, "self"), day: -16 }, att: [] });
}

function haimLog(w: World, h: Person) {
  const c = h.enr[0]!;
  const g = h.enr[1]!;
  const rows: LogRow[] = [
    { day: -44, role: "companion", who: "רונית", pid: h.id, kind: "act", text: "שיחת היכרות בבית. חשוב לו: לפגוש אנשים, לזוז בביטחון, לדבר עם הנכדים. מתקשה עם הטלפון." },
    { day: -38, role: "companion", who: "רונית", pid: h.id, kind: "act", text: "נבנה סל ראשון: מועדון חברתי. חיים אישר." },
    { day: -27, role: "companion", who: "רונית", pid: h.id, kind: "act", text: "נוספה התעמלות מותאמת בפארק. חיים אישר." },
    { day: -16, role: "citizen", who: full(h), pid: h.id, kind: "act", text: "נכנס להמתנה לשיווי משקל ומניעת נפילות. הקבוצה מלאה." },
  ];
  for (const e of [c, g]) for (const [d, k] of e.att) if (d > -16) rows.push({ day: d, role: "provider", who: svcOf(w, e.svc).provider, pid: h.id, kind: "event", text: `${k === "came" ? "הגיע" : "לא הגיע"} ל${tpl(svcOf(w, e.svc)).short}` });
  h.lastContact = -27;
  w.log = rows.sort((a, b) => a.day - b.day);
}

function guide(w: World, k: "start" | "slip" | "end") {
  const h = person(w, HAIM);
  if (k === "end") {
    w.guided = false;
    return;
  }
  if (k === "start") {
    for (const e of h.enr) if (e.status === "active") svcOf(w, e.svc).taken--;
    Object.assign(h, { enr: [], led: [], goals: [], barriers: [{ id: "digital", since: w.day }], joined: w.day, lastContact: w.day, handled: undefined, dismissed: {}, meas: [{ day: w.day, by: "רונית", a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
    w.log = w.log.filter((l) => l.pid !== HAIM);
    w.guided = true;
    // במסלול המודרך כל בחירה אפשרית: בכל שירות בשכונה, חוץ מזה שיש אליו תור, יש לפחות מקום אחד
    for (const s of w.services) {
      if (s.nb !== h.nb || s.tpl === "balance" || s.taken < tpl(s).cap) continue;
      for (const p of w.people) { const e = p.id !== HAIM && p.enr.find((x) => x.svc === s.id && x.status === "active"); if (e) { end(w, e, "סיום טבעי"); break; } }
    }
    log(w, { role: "companion", who: "רונית", pid: HAIM, kind: "act", text: "חיים הצטרף לתוכנית" });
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

/** בן או בת זוג לדרך: מישהו מאותה קבוצה, שמגיע באופן קבוע והסכים שיספרו עליו. */
export function buddies(w: World, p: Person, s: Service): { name: string; weeks: number; min: number }[] {
  return (w.pals?.[s.id] ?? pals(w, s)).filter((q) => q.id !== p.id).map((q) => ({ name: q.name, weeks: q.weeks, min: 2 + Math.floor(hash("d", p.id, q.id) * 7), k: hash("d", p.id, q.id) })).sort((a, b) => a.k - b.k).slice(0, 3);
}
/** מי שהסכים ללוות אחרים לשירות הזה, ומגיע אליו באופן קבוע */
export function pals(w: World, s: Service) {
  const out: { id: string; name: string; weeks: number }[] = [];
  for (const q of w.people) {
    if (q.nb !== s.nb || !q.share || q.hospital !== undefined) continue;
    const e = q.enr.find((x) => x.svc === s.id && x.status === "active");
    if (!e || trailing(e) > 0 || e.att.length < 4) continue;
    out.push({ id: q.id, name: full(q), weeks: Math.max(1, Math.round((w.day - e.start) / 7)) });
  }
  return out;
}

/** שירות אישי שמבוטל פחות מ-48 שעות לפני נספר. קבוצה לא. */
export const lateFee = (kind: string, days: number) => (kind === "single" || kind === "home") && days < 2;
export const when = (s: Service) => `${s.days.map((x) => DOW[x]).join(" ו")} ב-${s.hour}`;

function applyFix(w: World, p: Person, fix: Fix, consent: "app" | "voice", bs: BarrierId[] = []): string {
  if (fix.k === "refer") return `הפניה ל${fix.to}, בהסכמה`;
  const s = svcOf(w, fix.svc);
  const t = tpl(s);
  if (fix.k === "remind" || fix.k === "buddy" || fix.k === "escort") {
    const e = p.enr.find((x) => x.svc === fix.svc && (x.status === "proposed" || x.status === "active"));
    if (!e) return "";
    if (fix.k === "remind") {
      e.reminder = true;
      return `תזכורת בשיחה קולית בערב לפני ${t.short}`;
    }
    if (fix.k === "buddy") {
      e.buddy = fix.buddy;
      if (e.status === "active") solve(p, "alone", w.day);
      return `הולכים יחד ל${t.short}: ${p.first} ו${fix.buddy}`;
    }
    let d = w.day + 1;
    while (!s.days.includes(wd(d))) d++;
    e.escort = d;
    e.buddy = `${w.comps.find((c) => c.id === p.comp)!.name}, בפעם הראשונה`;
    return `ליווי למפגש הראשון של ${t.short}, ${rel(d, w.day)}`;
  }
  const old = fix.k === "swap" ? p.enr.find((x) => x.id === fix.eid) : undefined;
  // הקושי שעלה בשיחה, אם השירות החדש באמת עונה עליו
  const cause = bs.find((b) => t.helps.includes(b)) ?? bs.find((b) => (b === "hours" || b === "far") && !hits(p, s).includes(b));
  const sel = reasonOf(w, p, s, "comp", cause);
  if (consent === "app") {
    const e = newEnr(w, p, s, "proposed", "companion", w.day, sel);
    e.replaces = old?.id;
    e.note = old ? `במקום ${tpl(svcOf(w, old.svc)).name}` : "תוספת לסל";
    return `נשלחה הצעה: ${t.name}${s.hour ? `, ${when(s)}` : ""}`;
  }
  accept(w, p, s, old, sel);
  return `${say(p, "אישר", "אישרה")} בשיחה: ${t.name}${s.hour ? `, ${when(s)}` : ""}`;
}
function accept(w: World, p: Person, s: Service, old?: Enrollment, sel?: Pick) {
  if (old && old.status === "active") end(w, old, "הוחלף");
  const wasWait = p.enr.find((e) => e.status === "wait" && tpl(svcOf(w, e.svc)).key === s.tpl);
  if (wasWait) end(w, wasWait, "נמצא מקום");
  return newEnr(w, p, s, "active", "companion", w.day + 1, sel);
}

export function apply(w: World, a: Action): void {
  switch (a.t) {
    case "tick": {
      const agg = { day: w.day, sessions: 0, came: 0, points: 0, notes: [] as string[] };
      for (let i = 0; i < a.days; i++) {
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
      return;
    }
    case "enroll": {
      const p = person(w, a.pid);
      const s = svcOf(w, a.svc);
      const b = check(w, p, s);
      if (b && b.code !== "full") return;
      const st = b ? "wait" : "active";
      const e = newEnr(w, p, s, st, a.role, w.day + (tpl(s).kind === "product" ? 0 : 1), a.role === "citizen" && a.rec ? reasonOf(w, p, s, "sys") : a.over && a.role === "companion" ? { ...reasonOf(w, p, s, "comp"), over: a.over } : undefined);
      if (st === "wait") e.start = w.day;
      log(w, { role: a.role, who: actor(w, a.role, p), pid: p.id, kind: "act", text: `${st === "wait" ? `המתנה ל${tpl(s).name}` : `${tpl(s).kind === "product" ? "הזמנה" : "הרשמה"} ל${tpl(s).name}${s.hour ? `, ${when(s)}` : ""}`}${a.over && a.role === "companion" ? `. בחירה של המלווה: ${OVER[a.over]}` : ""}` });
      return;
    }
    case "leave": {
      const p = person(w, a.pid);
      const e = p.enr.find((x) => x.id === a.eid)!;
      const t = tpl(svcOf(w, e.svc));
      end(w, e, a.why ? `לבקשת האזרח: ${NOPE[a.why].about}` : "לבקשת האזרח");
      log(w, { role: a.role, who: actor(w, a.role, p), pid: p.id, kind: "act", text: `יציאה מ${t.name}. הנקודות השמורות חזרו.` });
      return;
    }
    case "cancel": {
      const p = person(w, a.pid);
      const e = p.enr.find((x) => x.id === a.eid)!;
      const t = tpl(svcOf(w, e.svc));
      if (recorded(e, a.day)) return;
      const late = lateFee(t.kind, a.day - w.day);
      e.att.push([a.day, "cancelled"]);
      e.att.sort((x, y) => x[0] - y[0]);
      const s = svcOf(w, e.svc);
      if (late) charge(w, p, w.day, ptsOf(s), e.id);
      log(w, { role: a.role, who: actor(w, a.role, p), pid: p.id, kind: "act", text: `${say(p, "הודיע שלא יגיע", "הודיעה שלא תגיע")} ל${t.short} ${rel(a.day, w.day)}. ${late ? `ביטול מאוחר: ${ptsOf(s)} נקודות ירדו` : `${ptsOf(s)} נקודות חזרו`}.` });
      return;
    }
    case "answer": {
      const p = person(w, a.pid);
      const e = p.enr.find((x) => x.id === a.eid)!;
      const s = svcOf(w, e.svc);
      const old = p.enr.find((x) => x.id === e.replaces);
      p.enr = p.enr.filter((x) => x !== e);
      if (a.yes) {
        const n = accept(w, p, s, old, e.sel);
        n.buddy = e.buddy;
        // מי שיש לו עם מי ללכת, כבר לא יוצא לבד
        if (n.buddy) solve(p, "alone", w.day);
        n.reminder = e.reminder;
      } else refuse(p, s, a.why);
      log(w, { role: "citizen", who: full(p), pid: p.id, kind: "act", text: `${a.yes ? say(p, "אישר", "אישרה") : say(p, "דחה", "דחתה")} את ההצעה: ${tpl(s).name}${!a.yes && a.why ? `. ${NOPE[a.why].about}` : ""}` });
      return;
    }
    case "callback": {
      const p = person(w, a.pid);
      p.callback = w.day;
      log(w, { role: "citizen", who: full(p), pid: p.id, kind: "act", text: say(p, "ביקש שיחזרו אליו", "ביקשה שיחזרו אליה") });
      return;
    }
    case "goals": {
      const p = person(w, a.pid);
      const added = a.barriers.filter((b) => !open(p).includes(b));
      p.goals = a.goals.length ? a.goals : p.goals;
      if (a.call) p.callback = w.day;
      for (const b of p.barriers) if (b.solved === undefined && !a.barriers.includes(b.id)) b.solved = w.day;
      for (const b of added) p.barriers.push({ id: b, since: w.day });
      log(w, { role: a.role, who: actor(w, a.role, p), pid: p.id, kind: "act", text: `עדכון מה חשוב: ${p.goals.map((g) => GOALS[g].about).join(", ")}${a.barriers.length ? `. מה מקשה: ${a.barriers.map((b) => BARRIERS[b].about).join(", ")}` : ""}${a.call ? `. ${say(p, "ביקש", "ביקשה")} שיחה` : ""}` });
      return;
    }
    case "family": {
      const p = person(w, a.pid);
      if (p.family) p.family.on = a.on;
      log(w, { role: "citizen", who: full(p), pid: p.id, kind: "act", text: a.on ? `הרשאה ל${p.family?.name} לפעול בשמו` : `ביטול ההרשאה של ${p.family?.name}` });
      return;
    }
    case "noanswer": {
      const p = person(w, a.pid);
      p.tries++;
      p.snooze = workdays(w.day, 1);
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `לא ענה (ניסיון ${p.tries}). ${p.tries >= 3 ? "מומלץ ביקור בית." : `ניסיון נוסף ${rel(p.snooze, w.day)}.`}` });
      return;
    }
    case "talk": {
      const p = person(w, a.pid);
      for (const b of a.barriers) if (!open(p).includes(b)) p.barriers.push({ id: b, since: w.day });
      const res = a.fixes.length ? a.fixes.map((f) => applyFix(w, p, f, a.consent, a.barriers)).filter(Boolean).join(". ") : "אין צורך בשינוי";
      p.handled = w.day;
      (p.calls ??= []).push(w.day);
      p.lost = undefined;
      p.lastContact = w.day;
      p.callback = undefined;
      p.tries = 0;
      p.snooze = undefined;
      p.visit = undefined;
      const why = a.barriers.length ? `מה מקשה: ${a.barriers.map((b) => BARRIERS[b].about).join(", ")}. ` : "";
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `שיחה. ${why}${res}.${a.note ? ` "${a.note}"` : ""}` });
      return;
    }
    case "propose": {
      const p = person(w, a.pid);
      const s = svcOf(w, a.svc);
      if (check(w, p, s, a.eid)) return;
      const old = a.eid ? p.enr.find((x) => x.id === a.eid && x.status === "active") : undefined;
      const e = newEnr(w, p, s, "proposed", "companion", w.day, a.over ? { ...reasonOf(w, p, s, "comp"), over: a.over } : undefined);
      if (old) e.replaces = old.id;
      e.note = old ? `במקום ${tpl(svcOf(w, old.svc)).name}` : "תוספת לסל";
      p.lastContact = w.day;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `נשלחה הצעה: ${tpl(s).name}${s.hour ? `, ${when(s)}` : ""}${a.over ? `. בחירה של המלווה: ${OVER[a.over]}` : ""}` });
      return;
    }
    case "measure": {
      const p = person(w, a.pid);
      p.meas.push({ day: w.day, by: actor(w, "companion", p), a: a.a, sat: a.sat });
      p.handled = w.day;
      p.lastContact = w.day;
      (p.calls ??= []).push(w.day);
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: p.meas.length === 1 ? "מולאה מדידת כניסה" : `מולאה מדידה חוזרת, ${p.meas.length} בסך הכול` });
      return;
    }
    case "dismiss": {
      const p = person(w, a.pid);
      p.dismissed[a.tpl] = a.why;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `${T[a.tpl]!.name} ירד מההמלצות: ${a.why}` });
      return;
    }
    case "asked": {
      const p = person(w, a.pid);
      const k = `${p.nb}|${a.tpl}`;
      w.asked[k] = (w.asked[k] ?? 0) + 1;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `ביקש ואין בשכונה: ${T[a.tpl]!.name}. נספר במטה בלי שם.` });
      return;
    }
    case "roll": {
      const s = svcOf(w, a.svc);
      const t = tpl(s);
      const d = a.day ?? w.day;
      if (d > w.day) return;
      for (const p of w.people)
        for (const e of p.enr) {
          if (e.svc !== s.id || e.status !== "active" || e.start > d || recorded(e, d) || p.hospital !== undefined) continue;
          const ok = a.came.includes(e.id);
          mark(w, p, e, d, ok);
          if (p.comp === RONIT || w.real) log(w, { role: "provider", who: s.provider, pid: p.id, kind: "event", text: `${ok ? say(p, "הגיע", "הגיעה") : say(p, "לא הגיע", "לא הגיעה")} ל${t.short}` });
        }
      delete w.ops.nag[`gap|${s.id}|${d}`];
      log(w, { role: "provider", who: s.provider, kind: "act", text: `דיווח נוכחות: ${t.name}, ${dm(d)}. ${a.came.length} הגיעו.` });
      return;
    }
    case "hospital": {
      const p = person(w, a.pid);
      p.hospital = a.on ? w.day : undefined;
      if (!a.on) p.callback = w.day;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: a.on ? "דווח אשפוז. המפגשים הוקפאו והנקודות חזרו." : "חזרה הביתה. המפגשים הופעלו, ונקבעה שיחה." });
      return;
    }
    case "welcome": {
      const p = person(w, a.pid);
      p.goals = a.goals;
      p.barriers = a.barriers.map((id) => ({ id, since: w.day }));
      p.channel = a.channel;
      p.meas.push({ day: w.day, by: actor(w, "companion", p), a: a.a });
      p.handled = w.day;
      p.lastContact = w.day;
      p.calls = [w.day];
      if (a.avoid !== undefined) p.limit = { st: a.avoid ? "ask" : "none", day: w.day, by: actor(w, "companion", p) };
      p.visit = undefined;
      if (a.prefs && Object.keys(a.prefs).length) p.prefs = a.prefs;
      assignRoute(w, p);
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `שיחת היכרות והסכמה להצטרף. חשוב ${say(p, "לו", "לה")}: ${a.goals.map((g) => GOALS[g].about).join(", ")}${a.barriers.length ? `. מה מקשה: ${a.barriers.map((b) => BARRIERS[b].about).join(", ")}` : ""}. מולאה מדידת כניסה.` });
      return;
    }
    case "limit": {
      const p = person(w, a.pid);
      p.limit = { st: a.st, day: w.day, by: actor(w, "companion", p) };
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: a.st === "ask" ? "פעילות גופנית מחכה לבירור. עד אז היא לא מוצעת." : a.st === "no" ? "בורר: לא מציעים פעילות גופנית." : a.st === "ok" ? "בורר: אפשר להציע פעילות גופנית." : "אין הנחיה להימנע מפעילות גופנית." });
      return;
    }
    case "swap": case "prefs": case "felt": case "book": case "case": case "caseset": case "deliver": case "svcoff": {
      const x = applyFit(w, a, { add: (p, s, by, over) => newEnr(w, p, s, "active", by, w.day + (tpl(s).kind === "product" ? 0 : 1), over ? { ...reasonOf(w, p, s, "comp"), over } : undefined), end: (e, why) => end(w, e, why), deliver: (p, e) => deliver(w, p, e) });
      if (x.text) log(w, { role: x.role, who: x.who ?? actor(w, x.role, x.p), ...(x.p ? { pid: x.p.id } : {}), kind: "act", text: x.text });
      return;
    }
    case "view": {
      const p = person(w, a.pid);
      if (w.log.some((l) => l.day === w.day && l.kind === "view" && l.pid === p.id)) return;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "view", text: "צפייה בתיק" });
      return;
    }
    case "rules": {
      w.rules = { ...w.rules, ...a.rules, version: w.rules.version + 1 };
      log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: a.label });
      return;
    }
    case "guide":
      guide(w, a.k);
      return;
    case "decide":
      decide(w, a.key, a.choice);
      return;
    default: {
      const x = applyPolicy(w, a, (p, s, start) => newEnr(w, p, s, "active", "companion", start), (e, why) => end(w, e, why));
      if (x) {
        const own = "pid" in a;
        const p = x.pid ? w.people.find((q) => q.id === x.pid) ?? w.past?.find((q) => q.id === x.pid) : undefined;
        const by: Role = a.t === "appeal" ? a.role : "companion";
        if (x.text) log(w, { role: own || a.t === "suggest" ? by : "ops", who: own ? actor(w, by, p) : a.t === "suggest" ? "מלווה" : "ניהול", pid: x.pid, kind: own || a.t === "suggest" ? "act" : "decision", text: x.text });
        return;
      }
      if (a.t === "import") for (const u of a.upd ?? []) {
        const p = w.people.find((q) => q.ext === u.ext);
        if (!p) continue;
        const was = p.level;
        if (u.level >= 4) leaveProgram(w, p, "level", (e, why) => end(w, e, why));
        else p.level = u.level as 1 | 2 | 3;
        log(w, { role: "system", who: "קובץ זכאות", pid: p.id, kind: "event", text: u.level >= 4 ? `עלייה לרמה ${u.level}. יציאה מהתוכנית.` : `שינוי רמה: מ-${was} ל-${u.level}` });
      }
      const text = applyOps(w, a);
      if (text) log(w, { role: "ops", who: "ניהול", kind: a.t === "nag" ? "act" : "decision", text });
    }
  }
}
export { spread };

export const waiting = (w: World, nb: string, key: string) => {
  let n = 0;
  for (const p of w.people) if (p.nb === nb) for (const e of p.enr) if (e.status === "wait" && tpl(svcOf(w, e.svc)).key === key) n++;
  return n;
};

function decide(w: World, key: string, choice: string) {
  const [kind, nb, t] = key.split("|") as [string, string, string];
  const name = w.nbs.find((x) => x.id === nb)?.name ?? "";
  const base = { id: `d${++w.seq}`, key, day: w.day, nb, tpl: t, choice };
  if (choice === "later") {
    w.decisions.push({ ...base, title: `נדחה בשבועיים: ${T[t]?.name ?? name}`, owner: "מטה", check: w.day + 14, before: 0, metric: "wait" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: `נדחתה החלטה: ${T[t]?.name ?? ""} ${name}` });
    return;
  }
  if (kind === "open") {
    const tt = T[t]!;
    const like = w.services.find((s) => s.nb === nb && s.tpl === t);
    const hour = like ? (like.hour < "12" ? "10:15" : "11:30") : "11:00";
    const d0 = like ? (like.days[0]! + 3) % 5 : 1;
    w.services.push({ id: `${nb}-new${w.seq}`, tpl: t, nb, days: [d0], hour, walk: 7, place: like?.place ?? 'המתנ"ס, רחוב הגפן 12', provider: providerFor(t, nb), price: priceFor(t, nb), opened: w.day + 14, cancelP: 0.015, taken: 0 });
    const before = waiting(w, nb, t) + (w.asked[`${nb}|${t}`] ?? 0);
    w.decisions.push({ ...base, title: `לפתוח ${tt.name} ב${name}`, owner: "הרשות המקומית", check: w.day + 28, before, metric: "wait" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: `אושרה פתיחת קבוצה: ${tt.name}, ${name}. פתיחה ${dm(w.day + 14)}.` });
  } else if (kind === "load") {
    const n = w.people.filter((p) => p.nb === nb).length / w.comps.filter((c) => c.nb === nb).length;
    w.decisions.push({ ...base, title: `מלווה נוספת ל${name}`, owner: "הרשות המקומית", check: w.day + 42, before: Math.round(n), metric: "caseload" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: `אושר תקן מלווה נוסף: ${name}` });
  } else if (kind === "cancel") {
    w.decisions.push({ ...base, title: `שיחת בירור עם מפעיל המועדון ב${name}`, owner: "ועדת הסל", check: w.day + 28, before: cancelRate(w, nb), metric: "cancel" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: `בירור עם מפעיל על ביטולים: ${name}` });
  } else if (kind === "learn") {
    w.rules = { ...w.rules, learn: true, version: w.rules.version + 1 };
    w.decisions.push({ ...base, title: "ההתאמה לומדת מהתמדה לפי סוג הקושי", owner: "ועדת הסל", check: w.day + 56, before: 0, metric: "learn" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: "אושר: ההתאמה משתמשת בנתוני ההתמדה לפי סוג הקושי" });
  }
}

export function cancelRate(w: World, nb: string, key = "club", from = w.day - 42) {
  const ids = new Set(w.services.filter((s) => s.nb === nb && s.tpl === key).map((s) => s.id));
  const all = new Set<string>();
  const off = new Set<string>();
  for (const p of w.people) if (p.nb === nb) for (const e of p.enr) if (ids.has(e.svc)) for (const [d, k] of e.att) if (d >= from) { all.add(`${e.svc}|${d}`); if (k === "provider") off.add(`${e.svc}|${d}`); }
  return all.size ? off.size / all.size : 0;
}
export { GOAL_IDS, CATS, kept, lastCame, active };
