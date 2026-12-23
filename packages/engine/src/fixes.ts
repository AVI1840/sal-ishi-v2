// מה אפשר לעשות: פתרונות אמיתיים לכל קושי, מתוך מה שיש בשכונה ונכנס לסל.
import { BARRIERS } from "./data";
import { check, hits, open, runs, svcOf, tpl } from "./core";
import { kept, match } from "./match";
import { buddies } from "./world";
import type { BarrierId, Enrollment, Fix, Person, Service, World } from "./types";
import { DOWS, pct } from "./util";

export interface Option {
  id: string;
  fix: Fix;
  /** פתרון ראשי מחליף או מוסיף שירות, משלים עוזר להגיע אליו */
  main: boolean;
  title: string;
  sub: string;
  proof?: string;
  b?: BarrierId;
  s?: Service;
}
const at = (s: Service) => (s.hour ? `${s.days.map((d) => DOWS[d]).join(", ")} ${s.hour}` : "ביקור אחד");

export function options(w: World, p: Person, e: Enrollment | undefined, bs: BarrierId[]): Option[] {
  const out: Option[] = [];
  const cur = e ? svcOf(w, e.svc) : undefined;
  const all = new Set([...open(p), ...bs]);
  const fake: Person = { ...p, barriers: [...all].map((id) => ({ id, since: w.day })) };
  const near = w.services.filter((s) => s.nb === p.nb && runs(w, s) && s.id !== cur?.id && !p.dismissed[s.tpl]);
  const usable = near
    .filter((s) => !check(w, p, s, e?.id))
    .filter((s) => !p.enr.some((x) => x.id !== e?.id && x.status === "active" && tpl(svcOf(w, x.svc)).key === s.tpl))
    .map((s) => ({ s, m: match(w, fake, s), left: hits(fake, s).filter((b) => b !== "digital") }));
  const swap = (s: Service, b?: BarrierId, note?: string) => {
    if (out.some((o) => o.s?.id === s.id)) return;
    const t = tpl(s);
    const main = b ?? [...all][0];
    const k = main ? kept(w, t.key, main) : kept(w, t.key);
    out.push({
      id: `s${s.id}`, main: true, s, b,
      fix: e && t.kind !== "product" ? { k: "swap", eid: e.id, svc: s.id } : { k: "add", svc: s.id },
      title: e && t.kind !== "product" ? `להחליף ל${t.name}` : `להוסיף ${t.name}`,
      sub: [at(s), s.walk ? `${s.walk} דק׳ הליכה` : s.place, note].filter(Boolean).join(" · "),
      proof: k.n >= 10 ? `${pct(k.kept / k.n)} התמידו${main ? " מבין אנשים עם אותו קושי" : ""} (${k.n})` : undefined,
    });
  };
  const best = (f: (x: (typeof usable)[number]) => boolean, n = 1) => usable.filter((x) => f(x) && tpl(x.s).kind !== "product").sort((a, b) => a.left.length - b.left.length || b.m.score - a.m.score).slice(0, n);
  const same = (s: Service) => !cur || tpl(s).cat === tpl(cur).cat;
  for (const b of bs) {
    if (b === "fall") {
      best((x) => same(x.s) && tpl(x.s).helps.includes("fall"), 2).forEach((x) => swap(x.s, b, "קבוצה קטנה, על כיסא יציב או עם תמיכה"));
      const bars = usable.find((x) => x.s.tpl === "bars");
      if (bars) swap(bars.s, undefined, "מוריד סיכון לנפילה בבית");
    }
    if (b === "shy") best((x) => same(x.s) && tpl(x.s).kind !== "group", 1).forEach((x) => swap(x.s, b, "קבוצה קטנה"));
    if (b === "hours") best((x) => (cur ? x.s.tpl === cur.tpl || same(x.s) : true) && !x.left.includes("hours"), 2).forEach((x) => swap(x.s, b, "בשעה אחרת"));
    if (b === "far") best((x) => same(x.s) && (!cur || x.s.walk < cur.walk), 1).forEach((x) => swap(x.s, b, "קרוב יותר"));
    if (b === "digital") {
      const h = near.find((s) => s.tpl === "phone1");
      if (h && !check(w, p, h) && !p.enr.some((x) => x.svc === h.id && x.status !== "ended")) out.push({ id: "ph", main: true, s: h, fix: { k: "add", svc: h.id }, title: `להוסיף ${tpl(h).name}`, sub: `${at(h)} · בבית` });
    }
    if (b === "mood") {
      best((x) => tpl(x.s).helps.includes("mood"), 1).forEach((x) => swap(x.s, b));
      out.push({ id: "ref", main: true, fix: { k: "refer", to: "עובדת סוציאלית" }, title: "להפנות לעובדת סוציאלית", sub: "בהסכמה. הפנייה נרשמת, בלי פרטי השיחה." });
    }
  }
  if (!out.some((o) => o.main && o.s) && !bs.length) best((x) => same(x.s) && !x.left.length, 2).forEach((x) => swap(x.s));
  return out;
}

/** מה עוזר להגיע לשירות שנבחר (או לשירות הקיים אם לא מחליפים) */
export function helpers(w: World, p: Person, s: Service, bs: BarrierId[]): Option[] {
  const out: Option[] = [];
  const t = tpl(s);
  const away = !["home", "remote", "product"].includes(t.kind);
  if (!away) return out;
  const alone = bs.includes("alone") || open(p).includes("alone");
  for (const b of buddies(w, p, s).slice(0, 2)) out.push({ id: `b${b.name}`, main: false, fix: { k: "buddy", svc: s.id, buddy: b.name }, title: `ללכת יחד עם ${b.name}`, sub: `${b.min} דקות הליכה ביניהם. ${b.weeks} שבועות בקבוצה, יש הסכמה ללוות אחרים.`, b: "alone" });
  out.push({ id: "esc", main: false, fix: { k: "escort", svc: s.id }, title: "ליווי שלי למפגש הראשון", sub: "נכנס ליומן שלך, כשעה", b: "alone" });
  out.push({ id: "rem", main: false, fix: { k: "remind", svc: s.id }, title: "תזכורת בשיחה קולית", sub: "בערב לפני כל מפגש, בלי אפליקציה", b: "digital" });
  return alone ? out : out.filter((o) => o.b !== "alone").concat(out.filter((o) => o.b === "alone").slice(0, 1));
}
export const names = (bs: BarrierId[]) => bs.map((b) => BARRIERS[b].about).join(", ");
