// העולם: קידום יום אחרי יום, והפעולות שמשנות אותו.
// הכול דטרמיניסטי: אותן פעולות באותו סדר נותנות תמיד אותה תוצאה.
import { template, tplBy } from "./catalog";
import { switchOver } from "./move";
import { BARRIERS, CATS, DEFAULT_RULES, GOALS, GOAL_IDS, T } from "./data";
import { active, capOf, check, full, hits, lastCame, open, person, ptsOf, recorded, relief, say, svcOf, tpl, trailing } from "./core";
import { kept } from "./match";
import { workdays } from "./triage";
import { applyOps, spread } from "./ops";
import { assignRoute, setCare } from "./care";
import { applyPolicy, leaveProgram } from "./policy";
import { reasonOf } from "./reason";
import { applyFit, NOPE, OVER, refuse } from "./fit";
import type { Action, BarrierId, Enrollment, Fix, LogRow, Person, Role, Service, World, Pick } from "./types";
import { NOW, type Ctx } from "./version";
import { correct, record, session, guest } from "./attendance";
import { settle } from "./billing";
import { charge, help } from "./money";
import { dm, DOW, hash, rel, wd } from "./util";

/** מה שמייצר נתוני תרגול ומצטרף לקידום היום. כשהנתונים אמיתיים (w.real) לא קוראים לו בכלל */
export interface Simulator {
  /** מפגשים ונוכחות של היום */
  day(w: World, d: number, notes: string[]): { sessions: number; came: number; points: number };
  evening(w: World, d: number, notes: string[]): void;
  morning(w: World, n: number): void;
  crew(w: World, n: number): void;
  respond(w: World, n: number): void;
  /** אדם שהסיפור שלו כתוב מראש, ולכן לא מגרילים לו */
  scripted(pid: string): boolean;
  /** אנשים שפעולות שלהם נרשמות ביומן */
  followed(w: World, p: Person): boolean;
  /** שם המלווה כשאין אדם בפעולה */
  lead: string;
  provider(tpl: string, nb: string): string;
  price(tpl: string, nb: string): number | undefined;
}
let simulator: Simulator | null = null;
export const simulate = (s: Simulator) => { simulator = s; };
const star = (w: World, pid: string) => !w.real && !!simulator?.scripted(pid);

export function log(w: World, x: Omit<LogRow, "day">) {
  w.log.push({ day: w.day, ...x });
}

export const actor = (w: World, role: Role, p?: Person): string =>
  role === "citizen" ? (p ? full(p) : "אזרח") : role === "companion" ? (w.comps.find((c) => c.id === (p?.comp ?? (w.real ? undefined : simulator?.lead)))?.name ?? "מלווה") : role === "state" ? "מטה התוכנית" : role === "ops" ? "ניהול" : "מפעיל";

export function newEnr(w: World, p: Person, s: Service, status: Enrollment["status"], by: Role, start = w.day, sel?: Pick): Enrollment {
  const t = tpl(s);
  const e: Enrollment = { id: `${t.tier === "qol" ? "q" : "e"}${++w.seq}`, svc: s.id, start, status, by, sel: sel ?? reasonOf(w, p, s, by === "citizen" ? "self" : by === "state" ? "sys" : "comp"), att: [] };
  p.enr.push(e);
  if (status === "active") {
    s.taken++;
    if (t.kind === "product") {
      e.order = w.day;
      // עד תחילת ההדגמה הכול כבר סופק. מכאן והלאה המפעיל מאשר
      if (w.day < 0 && !w.real && simulator) deliver(w, p, e);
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

export function end(w: World, e: Enrollment, why: string) {
  if (e.status === "active") svcOf(w, e.svc).taken--;
  // המתנה או הצעה שנסגרו: האדם אף פעם לא היה רשום
  if (e.status !== "active") e.never = true;
  e.status = "ended";
  e.end = w.day;
  e.why = why;
}

export const solve = (p: Person, b: BarrierId, d: number) => {
  const x = p.barriers.find((y) => y.id === b);
  if (x && x.solved === undefined) x.solved = d;
};

/** רישום נוכחות אחת, עם החיוב שלה */
export function mark(w: World, p: Person, e: Enrollment, day: number, ok: boolean) {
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
  for (const p of w.people) for (const e of p.enr) if (e.status === "wait" && !star(w, p.id)) (q.get(e.svc) ?? q.set(e.svc, []).get(e.svc)!).push({ p, e });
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

/** מקדם את העולם ביום אחד. כאן רק כללים; מה שקורה "מעצמו" בנתוני תרגול מגיע מ-Simulator */
export function step(w: World) {
  const d = w.day;
  const sim = w.real ? null : simulator;
  const notes: string[] = [];
  const t = sim?.day(w, d, notes) ?? { sessions: 0, came: 0, points: 0 };
  // שירות מוגבל בזמן נסגר ביום שנקבע, והשהיה מסתיימת לבד
  for (const p of w.people) {
    for (const e of p.enr) if (e.status === "active" && e.until !== undefined && e.until <= d) end(w, e, "התקופה הסתיימה");
    if (p.track?.until !== undefined && p.track.until <= d) setCare(w, p, "full", "סוף ההשהיה", "מערכת");
  }
  sim?.evening(w, d, notes);
  w.day = d + 1;
  const n = w.day;
  for (const c of w.comps) if (c.away && c.away.until < n) { c.away = undefined; log(w, { role: "system", who: "מערכת", kind: "event", text: `${c.name} חזרה לעבודה` }); }
  // שינוי בקבוצה שהגיע יומו
  for (const s of w.services) if (s.next && !s.status && s.until! <= n) switchOver(w, s);
  sim?.morning(w, n);
  if (wd(n) < 5) {
    sim?.crew(w, n);
    promote(w);
  }
  // החלטות שהגיע מועדן
  for (const s of w.services)
    if (s.opened === n && s.id.includes("new")) {
      const q: { p: Person; e: Enrollment }[] = [];
      for (const p of w.people) if (p.nb === s.nb) for (const e of p.enr) if (e.status === "wait" && tpl(svcOf(w, e.svc)).key === s.tpl) q.push({ p, e });
      q.sort((a, b) => (star(w, a.p.id) ? -1 : star(w, b.p.id) ? 1 : a.e.start - b.e.start));
      let got = 0;
      for (const { p, e } of q) {
        if (s.taken >= capOf(s)) break;
        const c = check(w, p, s, e.id);
        if (c && c.code !== "same") continue;
        end(w, e, "נפתחה קבוצה חדשה");
        if (star(w, p.id)) {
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
          if (got >= Math.min(tpl(s).cap, 9) || p.nb !== s.nb || star(w, p.id)) continue;
          if (!tpl(s).goals.some((g) => p.goals.includes(g)) || hits(p, s).length || check(w, p, s)) continue;
          newEnr(w, p, s, "active", "state", n);
          got++;
        }
        w.asked[key] = Math.max(0, w.asked[key]! - got);
      }
      log(w, { role: "system", who: "מערכת", kind: "event", text: `${tpl(s).name} נפתח ב${w.nbs.find((x) => x.id === s.nb)!.name}. ${got} נכנסו מההמתנה ומהבקשות.` });
      notes.push(`נפתחה קבוצה חדשה ב${w.nbs.find((x) => x.id === s.nb)!.name}: ${tpl(s).short}`);
    }
  sim?.respond(w, n);
  w.last = { day: d, sessions: t.sessions, came: t.came, points: t.points, notes };
}

/** מערכת ריקה, ליום הראשון בייצור: בלי אנשים, בלי שירותים ובלי סימולציה */
export const empty = (day: number): World => ({ day, nbs: [], comps: [], services: [], people: [], log: [], rules: structuredClone(DEFAULT_RULES), decisions: [], asked: {}, last: null, seq: 0, ops: { prov: [], pay: {}, batches: [], nag: {} }, real: true });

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

export function apply(w: World, a: Action, ctx: Ctx = NOW): void {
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
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `${tplBy(w, a.tpl)!.name} ירד מההמלצות: ${a.why}` });
      return;
    }
    case "asked": {
      const p = person(w, a.pid);
      const k = `${p.nb}|${a.tpl}`;
      w.asked[k] = (w.asked[k] ?? 0) + 1;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `ביקש ואין בשכונה: ${tplBy(w, a.tpl)!.name}. נספר במטה בלי שם.` });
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
          if (w.real || simulator?.followed(w, p)) log(w, { role: "provider", who: s.provider, pid: p.id, kind: "event", text: `${ok ? say(p, "הגיע", "הגיעה") : say(p, "לא הגיע", "לא הגיעה")} ל${t.short}` });
        }
      delete w.ops.nag[`gap|${s.id}|${d}`];
      log(w, { role: "provider", who: s.provider, kind: "act", text: `דיווח נוכחות: ${t.name}, ${dm(d)}. ${a.came.length} הגיעו.` });
      return;
    }
    case "report": {
      const s = svcOf(w, a.svc);
      settle(w, a.svc, a.day, () => record(w, a.svc, a.day, a, ctx.by, a.why));
      delete w.ops.nag[`gap|${s.id}|${a.day}`];
      log(w, { role: a.why ? "ops" : "provider", who: a.why ? "ניהול" : s.provider, kind: "act", text: `דיווח נוכחות: ${tpl(s).name}, ${dm(a.day)}. ${a.came.length} הגיעו.` });
      return;
    }
    case "fix": {
      const s = svcOf(w, a.svc);
      const before = session(w, a.svc, a.day)!.came.length;
      settle(w, a.svc, a.day, () => correct(w, a.svc, a.day, a, ctx.by, a.why));
      log(w, { role: "ops", who: "תיקון", kind: "act", text: `תיקון נוכחות: ${tpl(s).name}, ${dm(a.day)}. ${before} הגיעו, תוקן ל-${a.came.length}.` });
      return;
    }
    case "guest": {
      const s = svcOf(w, a.svc);
      settle(w, a.svc, a.day, () => guest(w, a.svc, a.day, person(w, a.pid), ctx.by));
      log(w, { role: "companion", who: "מלווה", pid: a.pid, kind: "act", text: `הגעה כאורח ל${tpl(s).short}, ${dm(a.day)}` });
      return;
    }
    case "fixask": {
      const s = svcOf(w, a.svc);
      (w.ops.asks ??= []).push({ id: `f${++w.seq}`, svc: a.svc, day: a.day, n: a.n, came: a.came, guests: a.guests, why: a.why, by: ctx.by, at: w.day, st: "open", rev: session(w, a.svc, a.day)?.rev ?? -1 });
      log(w, { role: "provider", who: s.provider, kind: "act", text: `בקשת תיקון נוכחות: ${tpl(s).name}, ${dm(a.day)}` });
      return;
    }
    case "fixset": {
      const x = w.ops.asks!.find((y) => y.id === a.id)!;
      const s = svcOf(w, x.svc);
      x.st = a.ok ? "ok" : "no";
      x.done = w.day;
      x.doneBy = ctx.by;
      if (a.why.trim()) x.answer = a.why.trim();
      if (a.ok) {
        settle(w, x.svc, x.day, () => (x.rev < 0 ? record(w, x.svc, x.day, x, x.by, x.why) : correct(w, x.svc, x.day, x, x.by, x.why)));
        delete w.ops.nag[`gap|${x.svc}|${x.day}`];
      }
      log(w, { role: "ops", who: "ניהול", kind: "decision", text: `${a.ok ? "אושר" : "נדחה"} תיקון נוכחות: ${tpl(s).name}, ${dm(x.day)}` });
      return;
    }
    case "hospital": {
      const p = person(w, a.pid);
      // אשפוז נשמר כתקופה: אחרי שחוזרים הביתה עדיין אי אפשר לדווח על הימים האלה
      if (!a.on && p.hospital !== undefined) (p.stays ??= []).push([p.hospital, w.day]);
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
    case "edit": {
      // הערכים עצמם לא ברישום. כאן רק מה שהשתנה, ו-named מחזיר אותם
      const p = person(w, a.pid);
      if (a.lang !== undefined) p.lang = a.lang;
      if (a.phone !== undefined) p.phoneSet = w.day;
      const what = [a.phone !== undefined && "טלפון", a.address !== undefined && "כתובת", a.contact !== undefined && "איש קשר", a.lang !== undefined && "שפה"].filter(Boolean).join(", ");
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "act", text: `עודכנו פרטים: ${what}` });
      return;
    }
    case "catalog": {
      const keys = new Set(a.rows.map((r) => `c-${r.code}`));
      w.catalog = [...(w.catalog ?? []).filter((t) => !keys.has(t.key)), ...a.rows.map(template)];
      log(w, { role: "ops", who: "מטה", kind: "decision", text: `עודכן קטלוג השירותים: ${a.rows.length} סוגים` });
      return;
    }
    case "view": {
      const p = person(w, a.pid);
      if (w.log.some((l) => l.day === w.day && l.kind === "view" && l.pid === p.id)) return;
      log(w, { role: "companion", who: actor(w, "companion", p), pid: p.id, kind: "view", text: "צפייה בתיק" });
      return;
    }
    case "rules": {
      const { past: _, ...next } = a.rules;
      const { past, version, ...old } = w.rules;
      w.rules = { ...old, ...next, version: version + 1, past: [...(past ?? []), { version, day: w.day, label: a.label, rules: old }].slice(-20) };
      log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: a.label });
      return;
    }
    case "decide":
      decide(w, a.key, a.choice);
      return;
    default: {
      const x = applyPolicy(w, a, (p, s, start) => newEnr(w, p, s, "active", "companion", start), (e, why) => end(w, e, why));
      if (x) {
        const own = "pid" in a;
        const p = x.pid ? w.people.find((q) => q.id === x.pid) ?? w.past?.find((q) => q.id === x.pid) : undefined;
        const by: Role = a.t === "appeal" ? a.role : a.t === "suggest" && a.role ? a.role : "companion";
        if (x.text) log(w, { role: own || a.t === "suggest" ? by : "ops", who: own ? actor(w, by, p) : a.t === "suggest" ? (a.role === "provider" ? a.name : "מלווה") : "ניהול", pid: x.pid, kind: own || a.t === "suggest" ? "act" : "decision", text: x.text });
        return;
      }
      if (a.t === "import") for (const u of a.upd ?? []) {
        const p = w.people.find((q) => q.ext === u.ext);
        if (!p) continue;
        if (u.lang !== undefined) p.lang = u.lang;
        if (u.mobility !== undefined) p.mobility = u.mobility;
        if (u.alone !== undefined) p.alone = u.alone;
        // שמות וטלפון לא ברישום. named מחזיר אותם
        const what = [(u.first !== undefined || u.last !== undefined) && "שם", u.phone !== undefined && "טלפון", u.lang !== undefined && "שפה", u.mobility !== undefined && "ניידות", u.alone !== undefined && "מגורים"].filter(Boolean).join(", ");
        if (what) log(w, { role: "system", who: "קובץ זכאות", pid: p.id, kind: "event", text: `עדכון מקובץ: ${what}` });
        if (u.level === undefined) continue;
        const was = p.level;
        if (u.level >= 4) leaveProgram(w, p, "level", (e, why) => end(w, e, why));
        else p.level = u.level as 1 | 2 | 3;
        log(w, { role: "system", who: "קובץ זכאות", pid: p.id, kind: "event", text: u.level >= 4 ? `עלייה לרמה ${u.level}. יציאה מהתוכנית.` : `שינוי רמה: מ-${was} ל-${u.level}` });
      }
      const text = applyOps(w, a, ctx);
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
    w.decisions.push({ ...base, title: `נדחה בשבועיים: ${tplBy(w, t)?.name ?? name}`, owner: "מטה", check: w.day + 14, before: 0, metric: "wait" });
    log(w, { role: "state", who: "מטה התוכנית", kind: "decision", text: `נדחתה החלטה: ${tplBy(w, t)?.name ?? ""} ${name}` });
    return;
  }
  if (kind === "open") {
    const tt = tplBy(w, t)!;
    const like = w.services.find((s) => s.nb === nb && s.tpl === t);
    const hour = like ? (like.hour < "12" ? "10:15" : "11:30") : "11:00";
    const d0 = like ? (like.days[0]! + 3) % 5 : 1;
    w.services.push({ id: `${nb}-new${w.seq}`, tpl: t, nb, days: [d0], hour, walk: 7, place: like?.place ?? "", provider: (w.real ? undefined : simulator?.provider(t, nb)) ?? like?.provider ?? "", price: (w.real ? undefined : simulator?.price(t, nb)) ?? like?.price, opened: w.day + 14, cancelP: 0.015, taken: 0 });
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
