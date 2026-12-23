// הסיפור של חיים ושל רונית. משמש את המסלול המודרך (apps/show) ואת הבדיקות בלבד, ולא את מסכי העבודה.
import type { Action, Enrollment, LogRow, Person, Policy, Service, World } from "@sal-ishi/engine/types";
import { LEAD, tell } from "./simulate";
import { Script, create as generate } from "./generate";
import { active, check, full, person, ptsOf, tpl } from "@sal-ishi/engine/core";
import { end, log, newEnr } from "@sal-ishi/engine/world";
import { rel } from "@sal-ishi/engine/util";
import { reasonOf } from "@sal-ishi/engine/reason";
import { svcOf } from "@sal-ishi/engine/core";
import { wd } from "@sal-ishi/engine/util";
import { apply as act } from "@sal-ishi/engine/world";

export * from "@sal-ishi/engine/world";
export const HAIM = "pz-000";
export const RONIT = LEAD;
type Guided = World & { guided?: boolean };
export type Guide = { t: "guide"; k: "start" | "slip" | "end" };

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
    (w as Guided).guided = false;
    return;
  }
  if (k === "start") {
    for (const e of h.enr) if (e.status === "active") svcOf(w, e.svc).taken--;
    Object.assign(h, { enr: [], led: [], goals: [], barriers: [{ id: "digital", since: w.day }], joined: w.day, lastContact: w.day, handled: undefined, dismissed: {}, meas: [{ day: w.day, by: "רונית", a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
    w.log = w.log.filter((l) => l.pid !== HAIM);
    (w as Guided).guided = true;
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

const find = (w: World, key: string, i = 0) => w.services.filter((s) => s.nb === "pz" && s.tpl === key)[i]!;

const SCRIPT: Script = {
  cast(w) {
    const h = w.people.find((p) => p.id === HAIM)!;
    Object.assign(h, { first: "חיים", last: "כ", g: "m", age: 78, level: 1, lang: "עברית", mobility: "walk", alone: true, morning: true, goals: ["people", "move", "family"], barriers: [], channel: "app", joined: -44, lastContact: -44, limit: { st: "none", day: -44, by: "רונית" }, share: true, family: { name: "מיכל", rel: "הבת", on: true }, meas: [{ day: -44, by: "רונית", a: [0, 0, 0, 3, 1, 1] }] } satisfies Partial<Person>);
  },
  seed: (w) => seedHaim(w, w.people.find((p) => p.id === HAIM)!),
  history: (w) => haimLog(w, w.people.find((p) => p.id === HAIM)!),
};
tell({ is: (pid) => pid === HAIM, always: (w, pid) => !!(w as Guided).guided && pid === HAIM });

export const create = (policy?: Partial<Policy>): World => generate(policy, SCRIPT);
export function apply(w: World, a: Action | Guide): void {
  if (a.t === "guide") guide(w, a.k);
  else act(w, a);
}
