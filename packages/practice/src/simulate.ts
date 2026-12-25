// הסימולציה של נתוני התרגול: מה שקורה "מעצמו" כשאין אנשים אמיתיים. לא חלק מהכללים.
import type { DocId, Enrollment, Person, World } from "@sal-ishi/engine/types";
import { MINUTES, setCare, slipping, suggestStage } from "@sal-ishi/engine/care";
import { type Simulator, deliver, end, log, mark, newEnr, simulate, solve } from "@sal-ishi/engine/world";
import { charge, help } from "@sal-ishi/engine/money";
import { came, capOf, chance, check, compNow, hits, open, ptsOf, recorded, say, sessions, tpl } from "@sal-ishi/engine/core";
import { flag } from "@sal-ishi/engine/triage";
import { gaps } from "@sal-ishi/engine/ops";
import { hash, wd } from "@sal-ishi/engine/util";
import { priceFor, providerFor } from "./data";
import { ranked } from "@sal-ishi/engine/match";
import { svcOf, trailing } from "@sal-ishi/engine/core";
import { shaping } from "./shape";

/** המלווה שהמבקר נכנס בתפקידה. אצלה מוצגות פניות מגוונות, ונרשם יומן */
export const LEAD = "pz-c0";

/** אדם שהסיפור שלו כתוב מראש. בנתוני תרגול רגילים אין כזה */
export interface Story {
  is(pid: string): boolean;
  /** מגיע לכל מפגש */
  always(w: World, pid: string): boolean;
}
let story: Story | null = null;
export const tell = (s: Story) => { story = s; };
export const scripted = (pid: string) => !!story?.is(pid);
/** מריץ בלי הסיפור, כמו במערכת שבה הוא לא טעון */
export function untold<T>(f: () => T): T {
  const was = story;
  story = null;
  try {
    return f();
  } finally {
    story = was;
  }
}

/** מה מלווה עושה ברקע כשהיא מטפלת בפנייה: פותרת קושי, מחליפה שירות או מוסיפה. */
function routine(w: World, p: Person, r: number) {
  const it = flag(w, p);
  if (!it) return;
  const fixed = shaping()?.sample.pid === p.id;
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
  if (fixed || ["hospital", "routine", "half", "level3", "review", "meal", "back"].includes(it.r)) return;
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
  if (m) return newEnr(w, p, m.s, "active", "companion", w.day + 1);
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
  if (!last || w.day - last.day !== 90 + Math.floor(h("c") * 12) || h("d") > 0.86 || (lead && p.comp === LEAD)) return;
  let c = 0;
  let mv = 0;
  for (const e of p.enr) { const t = tpl(svcOf(w, e.svc)); for (const a of e.att) if (a[1] === "came" && a[0] > last.day) { c++; if (t.goals.includes("move")) mv++; } }
  const week = c / 13;
  const up = (x: number, id: string, pr: number, dn: number) => Math.max(0, Math.min(3, x + (h(`u${id}`) < pr ? 1 : 0) + (h(`v${id}`) < pr - 0.55 ? 1 : 0) - (h(`w${id}`) < dn + 0.04 ? 1 : 0)));
  const s = Math.min(0.68, Math.max(0.08, week * 0.21 - 0.05));
  p.meas.push({ day: w.day, by, a: [up(last.a[0]!, "o", s, 0.14), up(last.a[1]!, "p", s, 0.12), up(last.a[2]!, "m", Math.min(0.9, (mv / 13) * 0.34), 0.12), up(last.a[3]!, "f", s * 0.16, 0.2), up(last.a[4]!, "l", s * 0.75, 0.16), up(last.a[5]!, "k", Math.min(0.8, s * 1.1), 0.08)], sat: Math.min(3, 1 + Math.floor(h("sat") * 1.3 + s * 2)) });
}

export const SIMULATOR: Simulator = {
  lead: LEAD,
  scripted,
  followed: (_w, p) => p.comp === LEAD,
  provider: providerFor,
  price: priceFor,
  day(w, d, notes) {
    const lead = d >= 0;
    let ses = 0;
    let cameN = 0;
    let points = 0;
    const off = new Set<string>();
    const today = new Set<string>();
    for (const s of w.services)
      if (!s.status && s.opened <= d && s.days.includes(wd(d)) && !s.off?.includes(d)) {
        // חלק קטן מהמפעילים לא מדווחים בזמן. זה מה שמסך הניהול תופס
        if (d >= -6 && s.nb !== "pz" && hash("quiet", s.id, d) < 0.045) continue;
        today.add(s.id);
        ses++;
        if (hash("off", s.id, d) < s.cancelP) off.add(s.id);
      }
    for (const p of w.people) {
      if (p.joined > d) continue;
      const mine = p.comp === LEAD && lead;
      for (const e of p.enr) {
        if (e.status !== "active" || e.start > d || !today.has(e.svc)) continue;
        const la = e.att[e.att.length - 1];
        const done = la && la[0] >= d ? e.att.find((a) => a[0] === d) : undefined;
        const s = svcOf(w, e.svc);
        const t = tpl(s);
        if (p.hospital !== undefined && !done) continue;
        const k = done ? done[1] : off.has(e.svc) ? "provider" : story?.always(w, p.id) || shaping()?.sample.pid === p.id ? "came" : hash("att3", p.id, e.svc, d) < chance(p, s, e) + (shaping()?.come(p.nb, d) ?? 0) ? "came" : "missed";
        if (!done) e.att.push([d, k]);
        const pay = k === "came" || (k === "missed" && (t.kind === "single" || t.kind === "home"));
        if (pay && !(done && p.led.some((l) => l[0] === d && l[2] === e.id))) { charge(w, p, d, ptsOf(s), e.id); help(p, s, d, e.id); }
        if (k === "came") cameN++;
        if (pay) points += ptsOf(s);
        if (mine) {
          const txt = k === "came" ? `${say(p, "הגיע", "הגיעה")} ל${t.short}` : k === "missed" ? `${say(p, "לא הגיע", "לא הגיעה")} ל${t.short}` : k === "provider" ? `${t.short}: המפעיל ביטל. הנקודות חזרו.` : "";
          if (txt) {
            log(w, { role: "provider", who: s.provider, pid: p.id, kind: "event", text: txt });
            if (scripted(p.id)) notes.push(`${p.first} ${txt}`);
          }
        }
        // החלטה רגילה להפסיק, לא קשורה לקושי
        if (e.status === "active" && !scripted(p.id) && shaping()?.sample.pid !== p.id && d - e.start > 20 && hash("quit", e.id, d) < 0.024 * (shaping()?.quit(p.nb, d) ?? 1)) end(w, e, "בחר להפסיק");
        else if (trailing(e) >= 5) {
          end(w, e, "הפסיק להגיע");
          if (mine) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: `המקום ב${t.short} שוחרר אחרי חמישה מפגשים בלי הגעה` });
        }
      }
    }
    return { sessions: ses, came: cameN, points };
  },
  evening(w, d, notes) {
    // הזמנות מסופקות אחרי שלושה ימים, אם המפעיל לא אישר קודם
    for (const p of w.people) for (const e of p.enr) if (e.status === "active" && e.order !== undefined && d - e.order >= 3) deliver(w, p, e);
    // מפעיל שקיבל תזכורת מדווח למחרת
    for (const g of gaps(w, d - 7, d + 1)) if (w.ops.nag[g.key] !== undefined) {
      for (const p of w.people) for (const e of p.enr) if (e.svc === g.s.id && e.status === "active" && e.start <= g.day && p.hospital === undefined && !recorded(e, g.day)) mark(w, p, e, g.day, hash("att3", p.id, e.svc, g.day) < chance(p, g.s, e) + (shaping()?.come(p.nb, g.day) ?? 0));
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
  },
  morning(w, n) {
    const lead = w.day - 1 >= 0;
    // הצטרפות ובחירה ראשונה, אשפוזים, חזרה מאשפוז
    for (const p of w.people) {
      if (p.joined > n || !p.comp) continue;
      // אדם חדש אצל מלווה ברקע: שיחת היכרות תוך יומיים
      if (!p.goals.length) {
        if (p.comp !== LEAD && p.assigned !== undefined && n - p.assigned >= 1 + Math.floor(hash("hi", p.id) * 2)) { p.goals = ["people", "move", "calm"]; p.lastContact = n; }
        continue;
      }
      if (p.hospital !== undefined && n - p.hospital > 9) {
        p.hospital = undefined;
        if (p.comp === LEAD && lead) log(w, { role: "system", who: "מערכת", pid: p.id, kind: "event", text: "חזרה מאשפוז. המפגשים הופעלו מחדש." });
      } else if (p.hospital === undefined && !scripted(p.id) && shaping()?.sample.pid !== p.id && hash("hosp", p.id, n) < 0.0005 * p.level) {
        p.hospital = n;
        if (p.comp === LEAD && lead) log(w, { role: "system", who: "קופת חולים", pid: p.id, kind: "event", text: "דווח אשפוז. המפגשים הוקפאו." });
      }
      if (scripted(p.id)) continue;
      const sample = shaping()?.sample;
      if (sample?.pid === p.id) {
        if (n === sample.from) for (const key of sample.does) {
          const s = w.services.find((x) => x.nb === p.nb && x.tpl === key)!;
          if (!p.enr.some((e) => e.svc === s.id && e.status === "active")) newEnr(w, p, s, "active", "companion").buddy = "שכנה";
        }
        continue;
      }
      if (hash("more", p.id, n) < (shaping()?.more(p.nb, n) ?? 0)) addBest(w, p, true);
      const k = n - p.joined;
      measured(w, p, k, lead);
      // עדכון שלב ברבעון, בצוות הרקע. אצל רונית מהיום והלאה המשתמש מעדכן
      if (k > 0 && (k - 24 - Math.floor(hash("sg", p.id) * 9)) % 88 === 0 && hash("sh", p.id, k) < 0.9 && !(lead && p.comp === LEAD) && p.track?.k !== "pause") stageNow(w, p, w.comps.find((c) => c.id === p.comp)!.name);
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
  },
  crew(w, n) {
    const crew = new Map<string, Person[]>();
    for (const p of w.people) if (p.joined <= n) { const c = compNow(w, p); (crew.get(c) ?? crew.set(c, []).get(c)!).push(p); }
    for (const c of w.comps) {
      if (c.id === LEAD && n > -3) {
        if (n > 0) for (const p of w.people) if (compNow(w, p) === c.id && !scripted(p.id)) { const it = flag(w, p); if (it && it.r !== "measure" && it.r !== "new" && n - it.due > 3) { routine(w, p, hash("rt", p.id, n)); log(w, { role: "companion", who: c.name, pid: p.id, kind: "act", text: "שיחה בשגרה, הפנייה נסגרה" }); } }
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
  },
  respond(w, n) {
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
  },
};
simulate(SIMULATOR);
