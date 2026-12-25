// הספק וניהול הספקים: מה היום, איפה עומד התשלום, איך זה עובד מול האחרים, ואיפה תלויים בספק אחד.
import { agg } from "./agg";
import { happened, session } from "./attendance";
import { live, runs, sessions, slot, tpl } from "./core";
import { CAT_IDS, SMALL } from "./data";
import { chances, suppliers, type Chance, type Supplier } from "./goals";
import { kept } from "./match";
import { DOC_IDS, DOCS, docState, provOf, provPay, type DocState } from "./ops";
import type { Cat, Service, World } from "./types";
import { num } from "./util";

export interface Day { n: number; first: string; next: { s: Service; day: number; done: boolean } | null }
/** המפגש הקרוב: קודם מה שהתקיים היום ועוד לא דווח, ואז המפגש הבא */
export function dayOf(w: World, prov: string, now: number): Day {
  const mine = w.services.filter((s) => s.provider === prov && runs(w, s) && s.hour);
  const today = mine.filter((s) => sessions(s, w.day, w.day + 1).length).sort((a, b) => a.hour.localeCompare(b.hour));
  const due = today.filter((s) => happened(s, w.day) && !session(w, s.id, w.day)).sort((a, b) => Math.abs(slot(a) - now) - Math.abs(slot(b) - now))[0];
  let next = due ? { s: due, day: w.day, done: false } : null;
  for (let d = w.day; !next && d < w.day + 8; d++) {
    const s = mine.filter((x) => sessions(x, d, d + 1).length && !session(w, x.id, d) && (d > w.day || slot(x) >= now)).sort((a, b) => a.hour.localeCompare(b.hour))[0];
    if (s) next = { s, day: d, done: false };
  }
  if (!next && today[0]) next = { s: today[0], day: w.day, done: true };
  return { n: today.length, first: today[0]?.hour ?? "", next };
}

export interface PayStep { name: "דווח" | "נבדק" | "אושר" | "הועבר"; done: boolean; text: string }
export interface PayFlow { month: number; due: number; steps: PayStep[]; block: string }
/** התשלום על חודש, בארבעה שלבים. שלב לא מסומן לפני שהקודם לו הושלם */
export function payFlow(w: World, prov: string, month: number): PayFlow {
  const r = provPay(w, prov, month);
  const came = r.lines.reduce((a, l) => a + l.came, 0);
  const held = r.held.reduce((a, x) => a + x.sum, 0);
  const failed = r.paid?.st === "failed";
  const approved = !!r.paid && !failed;
  const reported = r.gaps === 0 && came > 0;
  const checked = reported && (approved || !held);
  const paid = checked && r.paid?.st === "paid";
  return {
    month, due: r.due,
    steps: [
      { name: "דווח", done: reported, text: `${num(came)} הגעות` },
      { name: "נבדק", done: checked, text: r.gaps ? (r.gaps === 1 ? "חסר דיווח אחד" : `חסרים ${r.gaps} דיווחים`) : held && !approved ? "יש מפגש בבדיקה" : "הכול שלם" },
      { name: "אושר", done: checked && approved, text: approved ? "בקרה כספית אישרה" : "מחכה לבקרה" },
      { name: "הועבר", done: paid, text: paid ? `אסמכתה ${r.paid!.ref}` : failed ? "ההעברה חזרה" : "" },
    ],
    block: r.gaps ? (r.gaps === 1 ? "דיווח אחד חסר מעכב את כל החשבון" : `${r.gaps} דיווחים חסרים מעכבים את כל החשבון`)
      : failed ? "ההעברה חזרה, בטיפול הבקרה"
        : held && !approved ? `${num(held)} ₪ מחכים לבדיקת נוכחות` : "",
  };
}

export interface Compare { name: "הגעה" | "התמדה" | "דיווח"; mine: number | null; median: number | null }
export interface Mine { compare: Compare[]; docs: { name: string; state: DocState; until: number | null }[] }
/** איך זה עובד אצל הספק מול חציון הספקים. בלי שמות ובלי ערכים של ספק אחר */
export const mine = agg("mine", (w: World, prov: string): Mine => {
  const all = suppliers(w);
  const me = all.find((s) => s.name === prov);
  const kept = (s: Supplier) => (s.kept ? s.kept.kept / s.kept.n : null);
  const one = (name: Compare["name"], f: (s: Supplier) => number | null): Compare => {
    const xs = all.map(f).filter((v): v is number => v !== null).sort((a, b) => a - b);
    return { name, mine: me ? f(me) : null, median: xs.length >= SMALL ? xs[Math.floor(xs.length / 2)]! : null };
  };
  const p = provOf(w, prov);
  return {
    compare: [one("הגעה", (s) => s.arrival), one("התמדה", kept), one("דיווח", (s) => s.reporting)],
    docs: DOC_IDS.map((d) => ({ name: DOCS[d].name, state: p ? docState(w, p, d) : "bad", until: p?.docs[d] ?? null })),
  };
});

/** ארבע רשימות העבודה של ניהול הספקים */
export function groupSuppliers(all: Supplier[]) {
  const act = all.filter((s) => s.todo.some((t) => t.urgent > 1));
  return {
    act,
    grow: all.filter((s) => s.todo.some((t) => t.k === "grow")),
    top: all.filter((s) => !act.includes(s) && s.kept && s.kept.kept / s.kept.n >= 0.8 && (s.held ?? 1) >= 0.95 && (s.reporting ?? 1) >= 0.98),
    all,
  };
}

export interface Depend { nb: string; name: string; cells: { cat: Cat; n: number }[] }
/** כמה ספקים יש בכל תחום בכל שכונה. 1: תלות בספק יחיד */
export const dependency = agg("depend", (w: World): Depend[] =>
  live(w).map((nb) => ({ nb: nb.id, name: nb.name, cells: CAT_IDS.map((cat) => ({ cat, n: new Set(w.services.filter((s) => s.nb === nb.id && runs(w, s) && tpl(s).cat === cat).map((s) => s.provider)).size })) })));

export interface Offer extends Chance {
  /** מה מחזיק אנשים בסוג השירות הזה. ריק: עוד אין מספיק ניסיון */
  basis: string;
  /** כבר יש הצעה פתוחה מהספק */
  sent: boolean;
}
export const offers = agg("offers", (w: World, prov: string): Offer[] => chances(w, prov).map((c) => {
  const x = kept(w, c.tpl);
  return { ...c, basis: x.n >= 10 ? `${x.kept} מתוך ${x.n} התמידו שמונה שבועות` : "", sent: (w.ops.sug ?? []).some((s) => s.nb === c.nb && s.tpl === c.tpl && s.by === prov && (s.st === "open" || s.st === "committee")) };
}));
