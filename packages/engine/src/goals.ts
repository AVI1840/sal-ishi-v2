// מה שהמדינה וניהול הספקים צריכים לדעת: מטרות, שכונות, סוכנים וספקים. מצטבר בלבד, ובלי תאים קטנים.
import { agg } from "./agg";
import { allTpl, tplBy } from "./catalog";
import { active, came, capOf, isOff, live, runs, sessions, svcOf, tpl, trailing, util30 } from "./core";
import { BASE, CATS, CAT_IDS, isBody, SMALL } from "./data";
import { breadthOf, levels } from "./kpi";
import { ranked } from "./match";
import { byNb, cell, change, field, hide, needs, supply, works, type NbField, type Need } from "./metrics";
import { docState, DOC_IDS, DOCS, gaps, payments, provOf, type DocState } from "./ops";
import { flag, nextMeasure } from "./triage";
import type { BarrierId, Cat, Person, World, AgentId, NagDid } from "./types";
import { monthStart, num, pct } from "./util";

export interface Bar {
  name: string;
  /** null: מעט נתונים */
  v: number | null;
  text: string;
}
export type Evidence = "measured" | "direction" | "missing";
export const EVIDENCE: Record<Evidence, string> = { measured: "נמדד במלואו", direction: "כיוון: לפני ואחרי, בלי קבוצת השוואה", missing: "חסר כדי להוכיח" };
export interface Goal {
  key: string;
  who: "people" | "state";
  name: string;
  value: string;
  what: string;
  note: string;
  evidence: Evidence;
  weak: { title: string; bars: Bar[] };
  drivers: { title: string; bars: Bar[]; lines: string[]; note: string };
  next: { title: string; text: string; go: "needs" | "places" | "learn" | "numbers" | "suppliers" };
}

/** שיעור בקבוצה. כשהקבוצה, המשתפרים או השאר הם פחות מהסף, לא מוצג */
const rate = (k: number, n: number) => (n < SMALL || (k > 0 && k < SMALL) || (n - k > 0 && n - k < SMALL) ? null : k / n);
const bar = (name: string, v: number | null, text?: string): Bar => ({ name, v, text: v === null ? "מעט נתונים" : text ?? pct(v) });
/** מהחלש לחזק, ומה שאין עליו נתונים בסוף */
const worst = (xs: Bar[]) => [...xs].sort((a, b) => (a.v ?? 9) - (b.v ?? 9));
const here = (w: World) => w.people.filter((p) => p.joined <= w.day);
const twice = (ps: Person[]) => ps.filter((p) => p.meas.length > 1);
const delta = (p: Person, i: number) => p.meas.at(-1)!.a[i]! - p.meas[0]!.a[i]!;
/** מדדי השאלון לפי הסדר */
const Q = { out: 0, people: 1, move: 2, self: 3, alone: 4, choice: 5 };
const byPlace = (w: World, f: (ps: Person[]) => number | null) => worst(live(w).map((n) => bar(n.name, f(here(w).filter((p) => p.nb === n.id)))));
const improved = (w: World, i: number, ok: (d: number) => boolean = (d) => d > 0) => byPlace(w, (ps) => rate(twice(ps).filter((p) => ok(delta(p, i))).length, twice(ps).length));

/** הכותרת אומרת את מה שקורה, גם כשזה לא נוח */
export const headline = agg("headline", (w: World): string => {
  const c = change(w);
  if (c.two < SMALL) return "עוד אין מספיק מדידות חוזרות כדי לומר אם זה עובד";
  const up = (i: number) => c.rows[i]!.up - c.rows[i]!.down > 0.05;
  const good = up(Q.move) && up(Q.alone) ? "אנשים זזים יותר ופחות לבד" : up(Q.move) ? "אנשים זזים יותר" : up(Q.alone) ? "אנשים פחות לבד" : "עוד לא רואים שינוי בתנועה ובבדידות";
  // כשהתפקוד לא משתפר, המדד הוא מניעת הידרדרות: כמה לא ירדו לעומת הכניסה
  return up(Q.self) ? `${good}. התפקוד משתפר` : `${pct(1 - c.rows[Q.self]!.down)} שמרו על התפקוד או השתפרו. ${good}`;
});

export interface Shift {
  key: string;
  name: string;
  /** שיעורים מתוך מי שנמדד פעמיים. null: מעט נתונים */
  held: number | null;
  up: number | null;
  same: number | null;
  down: number | null;
}
/** לעומת לפני התוכנית: המדידה בכניסה מול האחרונה. בכל מדד כמה השתפרו, נשארו וירדו */
export const beforeAfter = agg("beforeAfter", (w: World): { n: number; rows: Shift[] } => {
  const c = change(w);
  if (c.two < SMALL) return { n: c.two, rows: [] };
  const rows = ([["self", "תפקוד עצמאי"], ["move", "פעילות גופנית"], ["out", "יציאה מהבית"], ["people", "מפגש עם אנשים"], ["alone", "בדידות"], ["choice", "בחירה ושליטה"]] as const).map(([key, name]) => {
    const r = c.rows[Q[key]]!;
    const parts = [r.up, r.same, r.down];
    // חלק קטן מהסף חושף את השאר, ולכן לא מוצגת אף אחת מהחלוקות
    const ok = parts.every((v) => rate(Math.round(v * c.two), c.two) !== null);
    return { key, name, held: ok ? 1 - r.down : null, up: ok ? r.up : null, same: ok ? r.same : null, down: ok ? r.down : null };
  });
  return { n: c.two, rows };
});

export const goals = agg("goals", (w: World): Goal[] => {
  const c = change(w);
  const two = c.two >= SMALL;
  const up = (i: number) => (two ? pct(c.rows[i]!.up) : "מעט נתונים");
  const nd = needs(w);
  const need = (f: (t: ReturnType<typeof allTpl>[number]) => boolean) => nd.find((n) => { const [k, , key] = n.key.split("|"); const t = key ? tplBy(w, key) : undefined; return k === "open" && !!t && f(t); });
  const nextNeed = (n: ReturnType<typeof need>, or: string): Goal["next"] => (n ? { title: n.title, text: n.why, go: "needs" } : { title: or, text: "אין כרגע החלטה פתוחה בנושא. מה מחזיק אנשים אפשר לראות במה למדנו.", go: "learn" });
  const often = (i: number): Goal["drivers"] => ({
    title: "מה קשור לשיפור",
    bars: [bar("פעמיים בשבוע ומעלה", c.hi >= SMALL ? c.rows[i]!.hi : null), bar("פחות מפעמיים", c.lo >= SMALL ? c.rows[i]!.lo : null)],
    lines: [],
    note: "שיעור המשתפרים, לפי תדירות ההשתתפות. קשר, לא סיבה.",
  });
  const person = (key: string, name: string, i: number, x: Pick<Goal, "value" | "what" | "note" | "next"> & { bars?: Bar[]; drivers?: Goal["drivers"] }): Goal => ({
    key, who: "people", name, value: x.value, what: x.what, note: x.note, next: x.next, evidence: "direction",
    weak: { title: "איפה חלש יותר", bars: x.bars ?? improved(w, i) },
    drivers: x.drivers ?? often(i),
  });

  // שוויון
  const lv = levels(w);
  const gap = Math.round(Math.abs(lv[0]!.util - lv[2]!.util) * 100);
  const old = here(w).filter((p) => p.joined <= w.day - 30);
  const avg = (ps: Person[]) => ps.reduce((a, p) => a + util30(w, p), 0) / Math.max(1, ps.length);
  const langs = [...new Set(old.map((p) => p.lang))].map((l) => ({ l, ps: old.filter((p) => p.lang === l) })).filter((x) => x.ps.length >= SMALL).map((x) => bar(x.l, avg(x.ps)));
  const spread = langs.length ? Math.round((Math.max(...langs.map((b) => b.v!)) - Math.min(...langs.map((b) => b.v!))) * 100) : 0;
  // ערך לכסף: החודש שעבר, רק מה שהתקיים ואומת
  const pay = payments(w, monthStart(monthStart(w.day) - 1));
  const paid = pay.reduce((a, r) => a + r.sum, 0), visits = pay.reduce((a, r) => a + r.came, 0);
  const nb = byNb(w);
  // שוק
  const types = breadthOf(w).flatMap((b) => b.types);
  const enough = types.filter((t) => t.n >= 3).length;
  const provs = new Set(w.services.filter((s) => runs(w, s)).map((s) => s.provider)).size;
  const one = single(w);
  const thin = CAT_IDS.map((cat) => ({ cat, n: one.filter((x) => x.cat === cat).length })).sort((a, b) => b.n - a.n)[0]!;
  const asked = Object.entries(w.asked).filter(([, n]) => n >= SMALL).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => { const [id, key] = k.split("|"); return `${tplBy(w, key!)!.short}: ${n} ביקשו, ${w.nbs.find((x) => x.id === id)!.name}`; });
  // מוכנות
  const share = c.due ? Math.min(1, c.two / c.due) : 0;

  return [
    person("prevent", "למנוע הידרדרות", Q.self, {
      value: two ? pct(1 - c.rows[Q.self]!.down) : "מעט נתונים", what: "שמרו על התפקוד העצמאי או השתפרו", note: two ? `${pct(c.rows[Q.self]!.down)} ירדו` : "עוד אין מספיק מדידות",
      bars: improved(w, Q.self, (d) => d >= 0),
      drivers: { title: "כמה אפשר לסמוך על זה", bars: [], lines: ["ירידה בתפקוד היא חלק מהגיל. בלי קבוצת השוואה לא יודעים מה היה קורה בלי הסל."], note: "קשר, לא סיבה." },
      next: { title: "קבוצת השוואה", text: "מסלול הניסוי כבר בנוי במערכת. צריך להחליט מי נכנס אליו, לפני הפתיחה.", go: "numbers" },
    }),
    person("lonely", "פחות בדידות", Q.alone, { value: up(Q.alone), what: "מרגישים פחות לבד", note: `${up(Q.people)} נפגשים עם יותר אנשים`, next: nextNeed(need((t) => t.cat === "resilience" || t.cat === "belonging"), "להזמין לקבוצות שיש בהן מקום") }),
    person("move", "יותר תנועה", Q.move, { value: up(Q.move), what: "עושים יותר פעילות גופנית", note: `${up(Q.out)} יוצאים יותר מהבית`, next: nextNeed(need(isBody), "להזמין לפעילות גופנית שיש בה מקום") }),
    person("choice", "בחירה ועצמאות", Q.choice, { value: up(Q.choice), what: "מרגישים שהם בוחרים בעצמם", note: "לפי שאלון, לא לפי הערכת הצוות", next: { title: "להרחיב את הבחירה", text: `בחירה אמיתית דורשת לפחות שלושה סוגי שירות בכל תחום. חסר ב-${supply(w).filter((s) => !s.ok).length} מקומות.`, go: "places" } }),
    {
      key: "equal", who: "state", name: "שוויון", value: `${gap} נק׳`, what: "פער ניצול בין רמת סיעוד 1 לרמה 3", note: `בין שפות: ${spread} נק׳`, evidence: "measured",
      weak: { title: "לפי רמת סיעוד", bars: worst(lv.map((l) => bar(`רמה ${l.level}`, l.n >= SMALL ? l.util : null))) },
      drivers: { title: "לפי שפה", bars: langs, lines: [], note: "ניצול הסל ב-30 יום, מי שבתוכנית חודש ומעלה." },
      next: { title: "שירותים שמגיעים הביתה", text: `${pct(lv[2]!.other)} מהאנשים ברמה 3 לא יוצאים מהבית, בהשהיה או יצאו מהתוכנית.`, go: "places" },
    },
    {
      key: "money", who: "state", name: "ערך לכסף", value: visits ? `${num(Math.round(paid / visits))} ₪` : "מעט נתונים", what: "לפעילות שהתקיימה ואומתה", note: `${num(visits)} הגעות בחודש שעבר`, evidence: "measured",
      weak: { title: "איפה הסל פחות מנוצל", bars: worst(nb.map((b) => bar(b.name, b.util))) },
      drivers: { title: "על מה משלמים", bars: [], lines: [`${num(paid)} ₪ לספקים בחודש שעבר`, "רק על נוכחות שדווחה ואומתה. מפגש בלי דיווח לא משולם."], note: "מה שלא נוצל לא משולם." },
      next: { title: "להעלות ניצול לפני שמרחיבים", text: `היעד ${pct(w.rules.target)}. הדרך: לפתוח את הקבוצות שביקשו ולהקל על שכונה עמוסה.`, go: "needs" },
    },
    {
      key: "market", who: "state", name: "שוק חזק ומגוון", value: String(provs), what: "ספקים בתוכנית, שירותים ומוצרים", note: `ב-${enough} מתוך ${types.length} סוגי שירות יש שלושה ומעלה`, evidence: "measured",
      weak: { title: "תחומים עם ספק יחיד", bars: live(w).map((n) => { const k = one.filter((x) => x.nb === n.id).length; return bar(n.name, k / CAT_IDS.length, `${k} מתוך ${CAT_IDS.length}`); }).sort((a, b) => b.v! - a.v!) },
      drivers: { title: "ביקוש שמחכה לספק", bars: [], lines: asked.length ? asked : ["אין כרגע בקשות בלי מענה."], note: "מה שאנשים ביקשו ואין בשכונה שלהם." },
      next: thin.n ? { title: `ספק שני ב${CATS[thin.cat].short}`, text: `ב-${thin.n} שכונות יש בתחום ספק אחד בלבד. לפתוח לספק נוסף לפני הרחבה.`, go: "suppliers" } : { title: "לשמור על המגוון", text: "בכל תחום ושכונה יש יותר מספק אחד.", go: "places" },
    },
    {
      key: "ready", who: "state", name: "מוכנות להרחבה", value: c.due >= SMALL ? pct(share) : "מעט נתונים", what: "מהמדידות החוזרות בוצעו בזמן", note: `${pct(c.t0 / Math.max(1, c.people))} נמדדו בכניסה`, evidence: "missing",
      weak: { title: "איפה חסרה מדידה חוזרת", bars: byPlace(w, (ps) => { const due = ps.filter((p) => p.meas[0] && w.day - p.meas[0].day >= 90); return rate(Math.min(due.length, twice(ps).length), due.length); }) },
      drivers: { title: "מה חסר כדי להוכיח", bars: [], lines: ["קבוצת השוואה פעילה", "הגדרה סופית למדד העצמאות", "יעדים שעוד לא נקבעו"], note: "כבר יש: שאלון אחיד, תשלום רק על מה שהוכח, ואותה מערכת לכל שכונה." },
      next: { title: "לסגור את ההגדרות", text: "בלי הגדרות אי אפשר לומר אם ההרחבה מוצדקת.", go: "numbers" },
    },
  ];
});

/** ההחלטות שבדף הראשון: קודם אלה שיש בהן היום מול צפוי */
export const threeNeeds = (ns: Need[]) => [...ns.filter((n) => n.shift), ...ns.filter((n) => !n.shift)].slice(0, 3);

export interface Place {
  id: string;
  name: string;
  n: number;
  util: number;
  load: number;
  late: number;
  first: number;
  field: NbField;
  /** מי שהתאים שלהם מוסתרים, יחד. אפשר להציג: זה מה שנשאר אחרי התאים הגלויים */
  rest: number;
  cats: { cat: Cat; n: number; ok: boolean; asked: number }[];
  /** כמה נמדדו פעמיים. 1: פחות מהסף */
  two: number;
  out: Bar[];
  /** בכל עדשה: להתמקד כאן */
  focus: { use: boolean; load: boolean; supply: boolean; out: boolean };
}
const mask = (n: number) => (n > 0 && n < SMALL ? 1 : n);
/** אותן שכונות בארבע עדשות: שימוש, ליווי, היצע ובחירה, ותוצאות */
export const places = agg("places", (w: World): Place[] => {
  const nb = byNb(w);
  const fl = field(w).map(hide);
  const sup = supply(w);
  const rows = nb.map((b) => {
    const cells = fl.find((x) => x.id === b.id)!;
    const left = b.n - [cells.moving, cells.need, cells.start].reduce((a: number, x) => a + (x !== null && x !== 1 ? x : 0), 0);
    const ps = twice(here(w).filter((p) => p.nb === b.id));
    const out = ([["יוצאים יותר", Q.out], ["פוגשים יותר", Q.people], ["פחות לבד", Q.alone]] as const).map(([name, i]) => bar(name, rate(ps.filter((p) => delta(p, i) > 0).length, ps.length)));
    return {
      id: b.id, name: b.name, n: b.n, util: b.util, load: b.load, late: mask(b.late), first: b.first, field: cells, rest: left >= SMALL ? left : 0,
      cats: sup.filter((s) => s.nb === b.id).map((s) => ({ cat: s.cat, n: s.n, ok: s.ok, asked: mask(s.asked) })), two: mask(ps.length), out,
    };
  });
  const low = Math.min(...rows.map((r) => r.util));
  const score = (r: (typeof rows)[number]) => (r.out.every((x) => x.v !== null) ? r.out.reduce((a, x) => a + x.v!, 0) : Infinity);
  const weak = Math.min(...rows.map(score));
  return rows.map((r) => ({ ...r, focus: { use: r.util === low, load: r.load > w.rules.caseload, supply: r.cats.some((c) => !c.ok), out: score(r) === weak } }));
});

/** מה מחזיק הכי טוב ומה הכי פחות, מתוך מה שיש עליו ניסיון */
export function learned(w: World, b: BarrierId | null) {
  const xs = works(w, b).filter((x) => x.n >= 15);
  return { best: xs.slice(0, 3), worst: xs.slice(3).slice(-2) };
}

export interface Single { nb: string; name: string; cat: Cat }
/** תחום בשכונה שיש בו ספק אחד בלבד */
export const single = agg("single", (w: World): Single[] =>
  live(w).flatMap((n) => CAT_IDS.filter((cat) => new Set(w.services.filter((s) => s.nb === n.id && runs(w, s) && tpl(s).cat === cat).map((s) => s.provider)).size === 1).map((cat) => ({ nb: n.id, name: n.name, cat }))));

export interface Todo {
  k: "doc" | "pay" | "cancel" | "grow" | "keep";
  title: string;
  text: string;
  action: string;
  urgent: 1 | 2 | 3;
  /** המפתח שבו נרשמת הפעולה */
  key: string;
  sent?: number;
  /** מה נרשם ביומן. בלי ערך: תזכורת */
  did?: NagDid;
}
export interface Supplier {
  name: string;
  nbs: string[];
  groups: number;
  /** 1: פחות מהסף */
  people: number;
  arrival: number | null;
  kept: { n: number; kept: number } | null;
  /** מפגשים שהתקיימו מתוך מה שתוכנן */
  held: number | null;
  reporting: number | null;
  docs: DocState;
  /** due null: למשתמש אין הרשאה לראות סכומים */
  pay: { due: number | null; gaps: number; paid: string };
  list: { id: string; name: string; nb: string; taken: number; cap: number }[];
  wait: number;
  todo: Todo[];
}
/** כל ספק לפי כל מדד בנפרד. אין ציון אחד, כי המשקלות לא הוכרעו */
const DID: Partial<Record<Todo["k"], NagDid>> = { keep: "check", cancel: "talk", grow: "grow" };
export const suppliers = agg("suppliers", (w: World): Supplier[] => {
  const from = w.day - 30;
  const miss = gaps(w, from, w.day);
  const month = payments(w, monthStart(monthStart(w.day) - 1));
  const names = [...new Set(w.services.filter((s) => s.status !== "draft" && s.status !== "closed").map((s) => s.provider))];
  return names.map((name) => {
    const ss = w.services.filter((s) => s.provider === name && s.status !== "draft" && s.status !== "closed");
    const ids = new Set(ss.map((s) => s.id));
    const people = new Set<string>(), off = new Set<string>();
    let came_ = 0, missed = 0, n = 0, k = 0, wait = 0;
    for (const p of w.people) for (const e of p.enr) {
      if (!ids.has(e.svc)) continue;
      if (e.status === "active") people.add(p.id);
      if (e.status === "wait") wait++;
      for (const [d, x] of e.att) if (d >= from && d < w.day) { if (x === "came") came_++; else if (x === "missed") missed++; else if (x === "provider") off.add(`${e.svc}|${d}`); }
      if (e.start <= w.day - 56 && e.att.length && !e.moved && tpl(svcOf(w, e.svc)).kind !== "product") { n++; if (e.att.some((a) => a[1] === "came" && a[0] >= e.start + 49 && a[0] <= e.start + 77)) k++; }
    }
    for (const s of ss) for (const d of s.off ?? []) if (d >= from && d < w.day) off.add(`${s.id}|${d}`);
    const planned = ss.filter((s) => s.hour).reduce((a, s) => a + sessions(s, from, w.day).length + (s.off ?? []).filter((d) => d >= from && d < w.day).length, 0);
    const missing = miss.filter((g) => ids.has(g.s.id)).length;
    const held = planned ? Math.max(0, 1 - off.size / planned) : null;
    const prov = provOf(w, name);
    const state = DOC_IDS.map((d) => ({ d, s: prov ? docState(w, prov, d) : ("bad" as DocState) }));
    const bad = state.find((x) => x.s === "bad") ?? state.find((x) => x.s === "soon");
    const row = month.find((r) => r.prov === name);
    const pay = { due: w.ops.noPay ? null : row?.due ?? 0, gaps: row?.gaps ?? 0, paid: row?.paid?.st ?? "" };
    const todo: Omit<Todo, "key" | "sent">[] = [];
    if (bad) todo.push(bad.s === "bad" ? { k: "doc", title: "מסמך חסר או פג", text: DOCS[bad.d].name, action: "לבקש מסמך", urgent: 3 } : { k: "doc", title: "מסמך עומד לפוג", text: DOCS[bad.d].name, action: "לבקש חידוש", urgent: 2 });
    if (isOff(w, "update") && todo[0]?.k === "doc") { if (bad!.s === "soon") todo.pop(); else todo[0]!.action = ""; }
    if (pay.gaps) todo.push({ k: "pay", title: "תשלום מעוכב", text: `${pay.due === null ? "התשלום מחכה" : `${num(pay.due)} ₪ מחכים`} לדיווח על ${pay.gaps === 1 ? "מפגש אחד" : `${pay.gaps} מפגשים`}`, action: isOff(w, "update") ? "" : "להזכיר לדווח", urgent: 3 });
    if (held !== null && 1 - held >= 0.075) todo.push({ k: "cancel", title: "מבטל מפגשים", text: `${pct(1 - held)} מהמפגשים בוטלו בחודש האחרון`, action: "לתאם שיחת בירור", urgent: 2 });
    if (n >= 15 && k / n < 0.6) todo.push({ k: "keep", title: "התמדה נמוכה", text: `${pct(k / n)} התמידו שמונה שבועות`, action: "לבדוק מה לא עובד", urgent: 2 });
    if (wait >= SMALL && !isOff(w, "map")) todo.push({ k: "grow", title: "יש ביקוש להרחבה", text: `${wait} ממתינים, והקבוצות מלאות`, action: "להציע קבוצה נוספת", urgent: 1 });
    return {
      name, nbs: [...new Set(ss.map((s) => w.nbs.find((x) => x.id === s.nb)!.name))], groups: ss.length, people: mask(people.size),
      arrival: came_ + missed >= SMALL ? came_ / (came_ + missed) : null, kept: n >= 15 ? { n, kept: k } : null, held,
      reporting: planned - off.size > 0 ? Math.max(0, 1 - missing / (planned - off.size)) : null,
      docs: bad?.s ?? "ok", pay, wait: mask(wait),
      list: ss.map((s) => ({ id: s.id, name: tpl(s).short, nb: w.nbs.find((x) => x.id === s.nb)!.name, taken: s.taken, cap: capOf(s) })),
      todo: todo.map((t) => ({ ...t, ...(DID[t.k] ? { did: DID[t.k] } : {}), key: `sup|${name}|${t.k}`, ...(w.ops.nag[`sup|${name}|${t.k}`] !== undefined ? { sent: w.ops.nag[`sup|${name}|${t.k}`] } : {}) })),
    };
  }).sort((a, b) => Math.max(0, ...b.todo.map((t) => t.urgent)) - Math.max(0, ...a.todo.map((t) => t.urgent)) || b.todo.length - a.todo.length || b.people - a.people);
});

export interface Chance { nb: string; place: string; tpl: string; service: string; n: number }
/** בקשות בלי מענה בסוגי שירות שהספק כבר נותן. מספרים בלבד, בלי אנשים */
export const chances = agg("chances", (w: World, prov: string): Chance[] => {
  if (isOff(w, "map")) return [];
  const mine = new Set(w.services.filter((s) => s.provider === prov && s.status !== "closed" && s.status !== "draft").map((s) => s.tpl));
  return Object.entries(w.asked)
    .map(([k, n]) => { const [nb, key] = k.split("|") as [string, string]; return { nb, place: w.nbs.find((x) => x.id === nb)?.name ?? "", tpl: key, service: tplBy(w, key)?.short ?? "", n }; })
    .filter((x) => mine.has(x.tpl) && x.n >= SMALL)
    .sort((a, b) => b.n - a.n);
});

export interface Agent {
  id: AgentId;
  name: "מיפוי" | "עדכון" | "התאמה" | "מוטיבציה" | "מדידה";
  /** מה עשה */
  did: string;
  /** מה מחכה לאדם */
  waits: string;
  /** על מה מסתכל */
  looks: string;
  /** איך מחליט */
  how: string;
  approves: string;
  forbidden: string;
  /** ממי מקבל נתונים */
  from: AgentId[];
  off: boolean;
  /** לא קיבל נתונים מסוכן כבוי */
  blocked: string;
}
export interface Agents { list: Agent[]; orchestrator: string; note: string }
/** חמישה סוכנים ומתזמר: כללים גלויים שרצים על הנתונים. אף אחד לא רושם, שולח או משלם לבד */
export const agents = agg("agents", (w: World): Agents => {
  const ps = here(w);
  const c = change(w);
  const asked = Object.values(w.asked).reduce((a, b) => a + b, 0);
  const gapsNow = gaps(w, monthStart(w.day), w.day).length;
  // ספק שעובד בכמה רשויות נספר פעם אחת
  const docs = [...new Map(w.ops.prov.map((p) => [p.name, p])).values()].reduce((a, p) => a + DOC_IDS.filter((d) => docState(w, p, d) !== "ok").length, 0);
  let matches = 0, offer = 0, stuck = 0, measure = 0, flags = 0, late = 0;
  for (const p of ps) {
    if (p.goals.length) {
      const ms = ranked(w, p);
      matches += ms.length;
      if (ms.some((m) => !m.block && tpl(m.s).cat !== "qol")) offer++;
    }
    if (active(p).some((e) => trailing(e, p.handled) >= 2)) stuck++;
    const nx = nextMeasure(p);
    if (nx !== null && w.day >= nx) measure++;
    const f = flag(w, p);
    if (f) { flags++; if (f.due < w.day) late++; }
  }
  const list: Omit<Agent, "off" | "blocked">[] = [
      { id: "map", from: [], how: "בכל תחום בכל שכונה: כמה שירותים פועלים מול המינימום, כמה ממתינים וכמה ביקשו", name: "מיפוי", did: `בדק ${w.services.filter((s) => runs(w, s)).length} שירותים ו-${cell(asked)} בקשות שלא נענו`, waits: `${needs(w).length} פערים מחכים להחלטה`, looks: "שירותים, ספקים, תפוסה, ומה אנשים ביקשו ואין, מול המינימום בכל תחום", approves: "רכזת ומטה", forbidden: "לפתוח או לסגור שירות" },
      { id: "update", from: [], how: "תוקף של כל מסמך מול היום, וכל מפגש שעבר בלי רשימת נוכחות", name: "עדכון", did: `בדק תוקף מסמכים ומפגשים בלי דיווח`, waits: `${docs === 1 ? "מסמך אחד" : `${num(docs)} מסמכים`} לחידוש ו${gapsNow === 1 ? "מפגש אחד" : `-${num(gapsNow)} מפגשים`} בלי דיווח`, looks: "תאריכים שעברו או מתקרבים, ומפגש שהסתיים בלי נוכחות", approves: "ניהול ספקים", forbidden: "לשנות נתון או לשלוח הודעה לבד" },
      { id: "match", from: [], how: "חמישה שיקולים לפי המשקלות, אחרי סינון של מה שלא מתאים או לא בטוח", name: "התאמה", did: `חישב ${num(matches)} התאמות`, waits: `${cell(offer)} אנשים עם הצעה פנויה`, looks: "מה חשוב לאדם, מה קשה לו, מה קרוב, ומה החזיק אצל אחרים", approves: "האדם עצמו, או המלווה יחד איתו", forbidden: "לרשום אדם לשירות" },
      { id: "motivate", from: ["match"], how: "שני מפגשים ברצף בלי הגעה, ומה האדם אמר שמקשה", name: "מוטיבציה", did: `מצא ${cell(stuck)} אנשים שפספסו פעמיים ברצף`, waits: `${cell(stuck)} הצעות לעידוד, לאישור המלווה`, looks: "נוכחות, קשיים ומה שהאדם אמר", approves: "המלווה", forbidden: "לפנות לאדם לבד או ללחוץ עליו" },
      { id: "measure", from: [], how: "אותן שאלות בכניסה ובהמשך, ומועד קבוע לכל מדידה", name: "מדידה", did: `השווה כניסה מול היום אצל ${cell(c.two)} אנשים`, waits: `${cell(measure)} מדידות חוזרות שהגיע זמנן`, looks: "שש שאלות בכניסה ובהמשך, ונוכחות", approves: "המלווה, וועדת הסל לפני כל שינוי בכללים", forbidden: "לטעון לסיבה, או להציג אדם מזוהה" },
  ];
  return {
    list: list.map((a) => {
      const off = isOff(w, a.id);
      const gone = a.from.filter((f) => isOff(w, f)).map((f) => list.find((x) => x.id === f)!.name);
      return { ...a, ...(off ? { did: "כבוי", waits: "לא מציע דבר" } : {}), off, blocked: !off && gone.length ? `לא קיבל נתונים מסוכן ${gone.join(", ")}, ולכן לא מציע להוסיף שירות` : "" };
    }),
    orchestrator: `המתזמר מפעיל את הסוכנים לפי הסדר, מסדר ${num(flags)} פניות בתור אחד (${cell(late)} באיחור), ועוצר לפני כל החלטה.`,
    note: "אלה כללים גלויים שרצים בפועל, לא מודל שפה.",
  };
});
