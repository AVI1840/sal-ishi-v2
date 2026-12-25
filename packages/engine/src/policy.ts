// כללי הסל שאינם הרשמה ונוכחות: מסלולי ליווי, הנחות, תקציב קהילה, תרומה, ארוחות, הצעות מהשטח ויציאה.
// מה שהוכרע פועל תמיד. מה שעוד לא הוכרע הוא null, ואז כל בקשה עולה לרמה הארצית או שהכלל כבוי.
import { allTpl } from "./catalog";
import { COST, OUTLIER, REF_MIN, T, TPL, BASE, FLOOR, CAT_IDS, WALLET } from "./data";
import { active, costNow, live, perMonth, person, wallet, priceOf, svcOf, tpl, util30, lastCame } from "./core";
import { CARE, CONTACT, setCare, STAGE, suggestStage } from "./care";
import type { Action, Cat, ContribId, Enrollment, ExitId, Person, Req, Service, Sug, World } from "./types";
import { dm, monthStart, num, sum } from "./util";

export const EXITS: Record<ExitId, string> = { level: "מעבר לרמה 4 ומעלה", moved: "מעבר דירה", died: "פטירה", asked: "לבקשת האדם" };
export const CONTRIB: Record<ContribId, string> = { led: "הוביל פעילות", org: "ארגן מפגש", cook: "בישל לחברים", vol: "עזר לאחרים" };
export const reqs = (w: World, nb?: string) => (w.ops.req ?? []).filter((r) => r.st === "open" && (!nb || r.nb === nb));
export const sugs = (w: World, nb?: string) => (w.ops.sug ?? []).filter((r) => (r.st === "open" || r.st === "committee") && (!nb || r.nb === nb));

export interface Fund {
  total: number;
  /** הנחות שתקציב הקהילה מימן */
  relief: number;
  contrib: number;
  spent: number;
  free: number;
}
/** תקציב הקהילה של שכונה בחודש: 20 ₪ לאדם. ממנו משלמים פעילות משותפת, הנחות ונקודות תרומה */
export function fund(w: World, nb: string): Fund {
  const a = monthStart(w.day);
  const ps = w.people.filter((p) => p.nb === nb && p.joined <= w.day);
  const total = ps.length * COST.community;
  const relief = sum(ps, (p) => sum((p.sub ?? []).filter((x) => x[0] >= a), (x) => x[1]));
  const contrib = sum(ps, (p) => sum((p.bonus ?? []).filter((x) => x[0] >= a), (x) => x[1]));
  const spent = sum((w.ops.comm ?? []).filter((x) => x.nb === nb && x.day >= a), (x) => x.sum);
  return { total, relief, contrib, spent, free: total - relief - contrib - spent };
}
/** עד איזו הנחה המלווה מוסמכת, ועד איזו הרכז. מעבר לזה, או מעבר למכסת האנשים, הרמה הארצית */
export function discLevel(w: World, p: Person, n: number): "comp" | "mgr" | "hq" {
  const { discComp, discMgr, discShare } = w.rules.policy;
  const ps = w.people.filter((x) => x.nb === p.nb && x.joined <= w.day);
  if (discShare !== null && !p.disc && (ps.filter((x) => x.disc).length + 1) / ps.length > discShare) return "hq";
  return n <= (discComp ?? 0) ? "comp" : n <= (discMgr ?? 0) ? "mgr" : "hq";
}
const mealOf = (w: World, p: Person) => active(p).find((e) => tpl(svcOf(w, e.svc)).gated);
/** כמה מקבלים ארוחות היום וכמה מותר, לפי רמה */
export function mealQuota(w: World, nb: string, l3: boolean) {
  const share = l3 ? w.rules.policy.meal3 : w.rules.policy.meal12;
  const ps = w.people.filter((p) => p.nb === nb && p.joined <= w.day && (p.level === 3) === l3);
  return { now: ps.filter((p) => mealOf(w, p)).length, max: share === null ? null : Math.floor(ps.length * share) };
}
export function mealBlock(w: World, p: Person): string {
  if (!w.services.some((s) => s.nb === p.nb && s.tpl === "meal" && !s.status)) return "אין בשכונה מפעיל לארוחות";
  if (mealOf(w, p)) return "כבר מקבלים ארוחות";
  const q = mealQuota(w, p.nb, p.level === 3);
  if (q.max === null || w.rules.policy.mealWeeks === null) return "המכסה עוד לא נקבעה";
  const s = w.services.find((x) => x.nb === p.nb && x.tpl === "meal" && !x.status)!;
  const month = sum(active(p), (e) => (tpl(svcOf(w, e.svc)).kind === "product" ? 0 : perMonth(svcOf(w, e.svc))));
  if (month + perMonth(s) > WALLET || costNow(w, s) > wallet(w, p).free) return `אין מקום בסל. הארוחות עולות ${perMonth(s)} נקודות בחודש, וצריך קודם להפסיק שירות אחר`;
  return q.now >= q.max ? `המכסה מלאה: ${q.now} מתוך ${q.max}` : "";
}
export const canLight = (w: World, p: Person) => !p.track && w.day - p.joined >= w.rules.policy.lightAfter;
/** נקודות תרומה שנשארו לאדם החודש. null: הערך עוד לא נקבע */
export function contribLeft(w: World, p: Person): number | null {
  const { contrib, contribCap } = w.rules.policy;
  if (contrib === null || contribCap === null) return null;
  return contribCap - sum((p.bonus ?? []).filter((x) => x[0] >= monthStart(w.day)), (x) => x[1]);
}
/** מי שכמעט לא משתתף, אחרי תקופה שנקבעה */
export function idle(w: World, p: Person): boolean {
  const n = w.rules.policy.reviewAfter;
  if (n === null || w.day - p.joined < n) return false;
  return util30(w, p) < w.rules.redFlag && (w.day - lastCame(p) >= 42 || util30({ ...w, day: w.day - 30 } as World, { ...p, led: p.led.filter((l) => l[0] < w.day - 30) }) < w.rules.redFlag);
}
export type Light = "red" | "amber" | "green";
/** רמזור: מעקב מינימלי גם על מי שעצמאי */
export function rag(w: World, p: Person): Light {
  if (p.hospital !== undefined || w.day - Math.max(lastCame(p), p.joined) >= 42) return "red";
  return util30(w, p) < w.rules.redFlag || w.day - Math.max(lastCame(p), p.joined) >= 21 ? "amber" : "green";
}

/** מחיר ייחוס: חציון המפעילים לאותו סוג שירות ברשות. לניטור, לא חוסם */
export function refPrice(w: World, key: string, auth?: string): number | null {
  const nbs = new Set(w.nbs.filter((n) => !auth || n.auth === auth).map((n) => n.id));
  const by = new Map<string, number>();
  for (const s of w.services) if (s.tpl === key && nbs.has(s.nb) && s.status !== "closed") by.set(s.provider, priceOf(s));
  const xs = [...by.values()].sort((a, b) => a - b);
  return xs.length < REF_MIN ? null : xs[Math.floor(xs.length / 2)]!;
}
export function outliers(w: World): { s: Service; ref: number; over: number }[] {
  return w.services.flatMap((s) => {
    if (s.status === "closed" || !BASE(tpl(s))) return [];
    const ref = refPrice(w, s.tpl, w.nbs.find((n) => n.id === s.nb)?.auth);
    const over = ref ? priceOf(s) / ref - 1 : 0;
    return ref && over > OUTLIER ? [{ s, ref, over }] : [];
  });
}
export interface Breadth {
  auth: string;
  cats: { c: Cat; n: number }[];
  types: { key: string; n: number }[];
}
/** דרישת הסל ברמת הרשות: שלושה שירותים בכל קטגוריה, ושלושה מפעילים לכל סוג שירות שמוצע */
export function breadth(w: World): Breadth[] {
  const auths = [...new Set(live(w).map((n) => n.auth ?? ""))];
  return auths.map((auth) => {
    const nbs = new Set(live(w).filter((n) => (n.auth ?? "") === auth).map((n) => n.id));
    const ss = w.services.filter((s) => nbs.has(s.nb) && !s.status && BASE(tpl(s)));
    return {
      auth,
      cats: CAT_IDS.map((c) => ({ c, n: new Set(ss.filter((s) => tpl(s).cat === c).map((s) => s.tpl)).size })),
      types: allTpl(w).filter((t) => BASE(t) && ss.some((s) => s.tpl === t.key)).map((t) => ({ key: t.key, n: new Set(ss.filter((s) => s.tpl === t.key).map((s) => s.provider)).size })),
    };
  });
}
export const ENOUGH = FLOOR;

type Add = (p: Person, s: Service, start?: number) => Enrollment;
type End = (e: Enrollment, why: string) => void;
/** אדם יוצא מהתוכנית: ההרשמות נסגרות, והתיק נשמר בנפרד לתשלום ולמחקר */
export function leaveProgram(w: World, p: Person, why: ExitId, end: End) {
  for (const e of p.enr) if (e.status !== "ended") end(e, "יציאה מהתוכנית");
  p.exit = { day: w.day, why };
  w.people = w.people.filter((x) => x !== p);
  (w.past ??= []).push(p);
  for (const r of w.ops.req ?? []) if (r.pid === p.id && r.st === "open") { r.st = "no"; r.done = w.day; }
}
function ask(w: World, p: Person, x: Pick<Req, "k" | "why" | "at"> & Partial<Req>) {
  const q = (w.ops.req ??= []);
  if (q.some((r) => r.pid === p.id && r.k === x.k && r.st === "open")) return false;
  q.push({ id: `r${++w.seq}`, pid: p.id, nb: p.nb, day: w.day, st: "open", ...x });
  return true;
}
const touch = (w: World, p: Person) => { p.handled = w.day; p.lastContact = w.day; (p.calls ??= []).push(w.day); };
const nameOf = (w: World, p: Person) => w.comps.find((c) => c.id === p.comp)?.name ?? "מלווה";

/** מחזיר טקסט ליומן. null: לא פעולה מהסוג הזה. ריק: הפעולה לא מותרת במצב הנוכחי */
export function applyPolicy(w: World, a: Action, add: Add, end: End): { text: string; pid?: string; state?: boolean } | null {
  const no = { text: "" };
  switch (a.t) {
    case "review": {
      const p = person(w, a.pid);
      touch(w, p);
      p.rev = w.day;
      if (a.res !== "adapt") ask(w, p, { k: "track", to: a.res, why: a.why, at: "mgr" });
      return { pid: p.id, text: `בחינה משותפת: ${a.res === "adapt" ? "ממשיכים בליווי מותאם" : a.res === "light" ? "הוצע ליווי מצומצם, מחכה לאישור הרכז" : "הוצעה השהיה של שלושה חודשים, מחכה לאישור הרכז"}. ${a.why}` };
    }
    case "track": {
      const p = person(w, a.pid);
      const was = p.track?.k ?? "full";
      if (a.k === "light" && was !== "light" && !canLight(w, p)) return no;
      const why = a.why?.trim() || "לבקשת האדם";
      setCare(w, p, a.k, why, nameOf(w, p));
      touch(w, p);
      return { pid: p.id, text: `${was === a.k ? `נבחן, ונשארים ב${CARE[a.k].name}` : a.k === "light" ? `מעבר ל${CARE.light.name}` : `חזרה ל${CARE.full.name}`}. ${why}` };
    }
    case "stage": {
      const p = person(w, a.pid);
      if (!STAGE[a.n]) return no;
      const last = p.stages?.at(-1);
      const x = { day: w.day, n: a.n, sug: suggestStage(w, p).n, by: nameOf(w, p), ...(a.lead ? { lead: true } : {}), ...(a.note?.trim() ? { note: a.note.trim() } : {}) };
      // תיקון באותו יום מחליף, כדי שטעות לא תיראה כמו שינוי
      if (last?.day === w.day) p.stages!.pop();
      (p.stages ??= []).push(x);
      return { pid: p.id, text: `שלב ${a.n}, ${STAGE[a.n].name}${a.lead ? ", עם תגית מוביל" : ""}${x.sug !== a.n ? `. ההצעה הייתה שלב ${x.sug}` : ""}${x.note ? `. ${x.note}` : ""}` };
    }
    case "spent": {
      const p = person(w, a.pid);
      if (!CONTACT[a.k] || !(a.min > 0 && a.min <= 480)) return no;
      // אותו סוג קשר באותו יום: המספר החדש מחליף
      p.work = (p.work ?? []).filter((x) => !(x[0] === w.day && x[1] === a.k));
      p.work.push([w.day, a.k, Math.round(a.min)]);
      if (a.k !== "coord") { p.lastContact = w.day; if (!p.calls?.includes(w.day)) (p.calls ??= []).push(w.day); }
      return no;
    }
    case "exit": {
      const p = person(w, a.pid);
      leaveProgram(w, p, a.why, end);
      return { pid: p.id, text: `יציאה מהתוכנית: ${EXITS[a.why]}` };
    }
    case "disc": {
      const p = person(w, a.pid);
      const at = discLevel(w, p, a.pct);
      if (a.pct <= 0 || a.pct > 100) return no;
      if (at === "comp") { p.disc = { pct: a.pct, by: "מלווה", day: w.day }; return { pid: p.id, text: `הנחה של ${a.pct}% בהשתתפות העצמית. ${a.why}` }; }
      return ask(w, p, { k: "disc", pct: a.pct, why: a.why, at }) ? { pid: p.id, text: `בקשת הנחה של ${a.pct}% עלתה ${at === "mgr" ? "לרכז השכונה" : "לרמה הארצית"}. ${a.why}` } : no;
    }
    case "appeal": {
      const p = person(w, a.pid);
      return ask(w, p, { k: "appeal", why: a.why, at: "hq" }) ? { pid: p.id, text: `ערר לוועדת הסל: ${a.why}` } : no;
    }
    case "meal": {
      const p = person(w, a.pid);
      if (mealBlock(w, p)) return no;
      const s = w.services.find((x) => x.nb === p.nb && x.tpl === "meal" && !x.status)!;
      const e = add(p, s, w.day + 1);
      e.until = w.day + w.rules.policy.mealWeeks! * 7;
      e.note = a.why;
      return { pid: p.id, text: `ארוחה חמה עד ${dm(e.until)}. ${a.why}` };
    }
    case "contrib": {
      const p = person(w, a.pid);
      const left = contribLeft(w, p);
      const n = Math.min(left ?? 0, w.rules.policy.contrib ?? 0);
      if (n <= 0 || fund(w, p.nb).free < n) return no;
      (p.bonus ??= []).push([w.day, n, a.what]);
      return { pid: p.id, text: `${CONTRIB[a.what]}: ${n} נקודות נוספו לסל, מתקציב הקהילה` };
    }
    case "suggest":
      (w.ops.sug ??= []).push({ id: `u${++w.seq}`, nb: a.nb, by: a.role === "provider" ? a.name : "צוות השכונה", name: a.name, tpl: a.tpl, note: a.note, day: w.day, st: "open" });
      return { text: `${a.role === "provider" ? "הצעה לקבוצה מספק" : "הצעה חדשה מהשטח"}: ${a.name}, ${w.nbs.find((n) => n.id === a.nb)?.name ?? ""}` };
    case "reqset": {
      const r = (w.ops.req ?? []).find((x) => x.id === a.id && x.st === "open");
      const p = r && w.people.find((x) => x.id === r.pid);
      if (!r || !p) return no;
      r.st = a.ok ? "ok" : "no";
      r.done = w.day;
      if (a.ok && r.k === "disc") p.disc = { pct: r.pct!, by: r.at === "mgr" ? "רכז" : "רמה ארצית", day: w.day };
      if (a.ok && r.k === "track") setCare(w, p, r.to!, r.why, "רכז השכונה", r.to === "pause" ? w.day + 90 : undefined);
      return { pid: p.id, text: `${r.k === "disc" ? `הנחה של ${r.pct}%` : r.k === "appeal" ? "ערר" : r.to === "pause" ? "השהיה של שלושה חודשים" : CARE.light.name}: ${a.ok ? "אושר" : "לא אושר"}` };
    }
    case "sugset": {
      const x = (w.ops.sug ?? []).find((y) => y.id === a.id);
      if (!x || (a.res === "ok" && x.tpl === "new" && x.st !== "committee")) return no;
      x.st = a.res;
      x.why = a.why;
      if (a.res === "ok" && !w.ops.prov.some((p) => p.name === x.name)) w.ops.prov.push({ id: `v${++w.seq}`, name: x.name, docs: {} });
      return { text: `${x.name}: ${a.res === "ok" ? "אושר ונוסף למפעילים. חסרים מסמכים" : a.res === "committee" ? "עבר לוועדת הסל" : `לא אושר. ${a.why}`}` };
    }
    case "comm": {
      if (a.sum <= 0 || a.sum > fund(w, a.nb).free) return no;
      (w.ops.comm ??= []).push({ day: w.day, nb: a.nb, sum: a.sum, what: a.what, by: "רכז" });
      return { text: `תקציב קהילה, ${w.nbs.find((n) => n.id === a.nb)!.name}: ${a.what}, ${num(a.sum)} ₪` };
    }
  }
  return null;
}
/** ימים שבהם נפתח חלון החלטה, למסך */
export const reqText = (r: Req) => (r.k === "disc" ? `הנחה של ${r.pct}% בהשתתפות העצמית` : r.k === "appeal" ? "ערר לוועדת הסל" : r.to === "pause" ? "השהיה של שלושה חודשים" : CARE.light.name);
export const sugType = (s: Sug) => (s.tpl === "new" ? "סוג שירות חדש" : T[s.tpl]!.name);

