// קבצים שיוצאים מהמערכת. כל דוח נבנה מאותם נתונים שעל המסך, ולכן אפשר לבדוק אחד מול השני.
import { ASK, CATS, SAT } from "./data";
import { capOf, came, everyone, tpl } from "./core";
import { careAt, CARE, minutes, ROUTE, routeRows } from "./care";
import { gaps, groups, payments } from "./ops";
import type { World } from "./types";
import { date, DOW, hash, pct } from "./util";

type Row = (string | number)[];
/** פתיחה של תא בסימן חישוב עלולה לרוץ כנוסחה באקסל, ולכן מנוטרלת */
const cell = (x: string | number) => {
  const s = typeof x === "string" && /^[=+\-@\t]/.test(x) ? `'${x}` : String(x);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (rows: Row[]) => `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`;
const iso = (d: number) => date(d).toISOString().slice(0, 10);
const nm = (w: World, id: string) => w.nbs.find((n) => n.id === id)?.name ?? id;
/** מזהה מחקר בנתוני ההדגמה. בשרת נוצר עם מפתח סודי, ובלי המפתח אי אפשר לחזור ממנו לתיק */
const demoId = (id: string) => Math.floor(hash("demo", id) * 0xffffffff).toString(36).padStart(7, "0");

export interface Report {
  id: string;
  name: string;
  about: string;
  who: string;
  names: boolean;
  rows: (w: World, o: { month: number; anon?: (id: string) => string }) => Row[];
}
export const REPORTS: Report[] = [
  {
    id: "attendance", name: "נוכחות", about: "שורה לכל מפגש: הגיעו, לא הגיעו, ביטולים, ואם חסר דיווח", who: "רכז שכונה, מטה", names: false,
    rows: (w, { month }) => {
      const m = new Map<string, number[]>();
      const kinds = ["came", "missed", "cancelled", "provider"];
      for (const p of everyone(w)) for (const e of p.enr) for (const [d, k] of e.att) if (d >= month && d < month + 31 && date(d).getUTCMonth() === date(month).getUTCMonth()) { const key = `${e.svc}|${d}`; const x = m.get(key) ?? m.set(key, [0, 0, 0, 0]).get(key)!; x[kinds.indexOf(k)]!++; }
      const miss = new Set(gaps(w, month, w.day).map((g) => `${g.s.id}|${g.day}`));
      for (const k of miss) if (!m.has(k) && date(+k.split("|")[1]!).getUTCMonth() === date(month).getUTCMonth()) m.set(k, [0, 0, 0, 0]);
      const out = [...m].map(([k, x]) => { const [id, d] = k.split("|"); const s = w.services.find((y) => y.id === id)!; return { s, d: +d!, x, k }; }).filter((r) => tpl(r.s).kind !== "product").sort((a, b) => a.d - b.d || a.s.id.localeCompare(b.s.id));
      return [["תאריך", "שעה", "שכונה", "שירות", "מפעיל", "הגיעו", "לא הגיעו", "ביטלו מראש", "ביטול מפעיל", "חסר דיווח"], ...out.map((r) => [iso(r.d), r.s.hour, nm(w, r.s.nb), tpl(r.s).name, r.s.provider, ...r.x, miss.has(r.k) ? "כן" : ""])];
    },
  },
  {
    id: "finance", name: "קובץ לכספים", about: "חשבונות שאושרו בלבד: שורה לכל קבוצה ולכל תיקון, ובנפרד מה שמעוכב או מחוץ להסכם", who: "מערכת הכספים", names: false,
    rows: (w, { month }) => {
      const out: Row[] = [["חודש", "מפעיל", "סוג שורה", "שכונה", "שירות", "מפגש או חודש מקור", "הגעות", "סכום בשקלים", "מועד אישור", "אסמכתה"]];
      const m = iso(month).slice(0, 7);
      for (const r of payments(w, month)) {
        if (!r.paid || r.paid.st === "failed") continue;
        const where = (id: string): [string, string] => { const s = w.services.find((x) => x.id === id); return s ? [nm(w, s.nb), tpl(s).name] : ["", ""]; };
        const row = (kind: string, svc: string, from: string, came: number | "", sum: number) => out.push([m, r.prov, kind, ...where(svc), from, came, sum, iso(r.paid!.day), r.paid!.ref ?? ""]);
        for (const l of r.lines) row("חשבון", l.s.id, m, l.came, l.sum);
        for (const x of r.adj) row("חשבון", x.svc, x.svc ? iso(x.day) : iso(x.month).slice(0, 7), "", x.sum);
        const all = r.sum + r.adj.reduce((a, x) => a + x.sum, 0);
        if (all < 0) row("חשבון", "", "יתרה לחשבון הבא", "", -all);
        for (const x of r.held) row("מעוכב באימות", x.svc, iso(x.day), "", x.sum);
        for (const x of r.outside) row("מחוץ להסכם", x.svc, iso(x.day), "", x.sum);
      }
      return out;
    },
  },
  {
    id: "payments", name: "תשלומים למפעילים", about: "שורה לכל קבוצה: מפגשים, הגעות, סכום ומצב האישור", who: "חשבות, רכז שכונה", names: false,
    rows: (w, { month }) => [["חודש", "מפעיל", "שכונה", "שירות", "מפגשים", "הגעות", "אי הגעות", "סכום בשקלים", "מפגשים בלי דיווח", "מצב", "אסמכתה"], ...payments(w, month).flatMap((r) => r.lines.map((l) => [iso(month).slice(0, 7), r.prov, nm(w, l.s.nb), tpl(l.s).name, l.sessions, l.came, l.missed, l.sum, l.gaps, r.paid ? (r.paid.st === "paid" ? "שולם" : r.paid.st === "failed" ? "חזר" : `אושר ${iso(r.paid.day)}`) : "ממתין", r.paid?.ref ?? ""]).concat(r.adj.map((x) => [iso(month).slice(0, 7), r.prov, "", `תיקון מ-${iso(x.month).slice(0, 7)}`, "", "", "", x.sum, "", "", ""])))],
  },
  {
    id: "groups", name: "שירותים ותפוסה", about: "כל הקבוצות: תפוסה, המתנה, דיווח וביטולים בארבעה שבועות", who: "רכז שכונה, מטה", names: false,
    rows: (w) => [["שכונה", "תחום", "שירות", "מפעיל", "ימים", "שעה", "רשומים", "קיבולת", "ממתינים", "דיווח נוכחות", "ביטולי מפעיל", "מצב"], ...groups(w).map((g) => [nm(w, g.s.nb), CATS[tpl(g.s).cat].name, tpl(g.s).name, g.s.provider, g.s.days.map((d) => DOW[d]).join(" "), g.s.hour, g.s.taken, tpl(g.s).kind === "product" ? "" : capOf(g.s), g.wait, pct(g.rep), pct(g.off), g.s.status === "paused" ? "מוקפא" : g.s.status === "draft" ? "בהקמה" : "פעיל"])],
  },
  {
    id: "research", name: "מדידה לחוקר", about: "שורה לכל מדידה, עם מזהה מחקר במקום שם. גיל בקבוצות של חמש שנים", who: "חוקר מאושר", names: false,
    rows: (w, { anon = demoId }) => [["מזהה מחקר", "שכונה", "קבוצת גיל", "רמת סיעוד", "ימים מההצטרפות", "מדידה מספר", ...ASK.map((q) => q.name), SAT.name, "הגעות עד המדידה", "סיבת יציאה", "מסלול ניסוי", "רמת ליווי במדידה", "דקות ליווי עד המדידה", "שלב שאושר"], ...everyone(w).flatMap((p) => p.meas.map((m, i): Row => [anon(p.id), nm(w, p.nb), `${Math.floor(p.age / 5) * 5}-${Math.floor(p.age / 5) * 5 + 4}`, p.level, m.day - p.joined, i + 1, ...m.a, m.sat ?? "", came(p, p.joined, m.day), p.exit?.why ?? "", p.route?.id ?? "", careAt(p, m.day), minutes(p, p.joined, m.day + 1), (p.stages ?? []).filter((s) => s.day <= m.day).at(-1)?.n ?? ""])).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(a[5]) - Number(b[5]))],
  },
  {
    id: "care", name: "זמן ליווי לפי מסלול", about: "שורה לכל שכונה ומסלול: אנשים, דקות לאדם, ובכמה מימי הקשר נרשם זמן. בלי פילוח לפי מלווה", who: "רכז שכונה, מטה, בקרה כספית", names: false,
    rows: (w, { month }) => { const to = Math.min(month + 31, w.day + 1); const x = (n: number | null, f: (y: number) => string | number) => (n === null ? "מעט אנשים" : f(n)); return [["חודש", "שכונה", "מסלול", "אנשים", "דקות לאדם ב-30 ימים", "כיסוי הרישום", "מימוש הסל", "בליווי מצומצם", "חזרו לליווי מלא"], ...w.nbs.filter((n) => !n.setup).flatMap((n) => routeRows(w, n.id, month, to).map((r) => [iso(month).slice(0, 7), n.name, r.id === "none" ? "לא בניסוי" : ROUTE[r.id].name, r.n || "מעט אנשים", x(r.min, Math.round), x(r.cover, pct), x(r.util, pct), x(r.light, (y) => y), x(r.back, (y) => y)]))]; },
  },
  {
    id: "log", name: "יומן פעולות", about: "מי עשה מה ומתי: החלטות, שיבוצים, אישורים, תזכורות וצפיות", who: "ביקורת, אבטחת מידע", names: false,
    rows: (w) => [["תאריך", "תפקיד", "מי", "סוג", "פעולה", "תיק"], ...w.log.filter((l) => l.kind !== "event").map((l) => [iso(l.day), { citizen: "אזרח", companion: "מלווה", state: "מטה", provider: "מפעיל", ops: "ניהול", system: "מערכת" }[l.role], l.role === "citizen" ? "אזרח" : l.who, { act: "פעולה", view: "צפייה", decision: "החלטה", event: "" }[l.kind], l.pid ? { view: "צפייה בתיק" }[l.kind as "view"] ?? "עדכון בתיק" : l.text, l.pid ?? ""])],
  },
];
/** תיאור העמודות של דוח המחקר, כדי שהקובץ יובן בלי לשאול */
export const CODEBOOK: Row[] = [["עמודה", "משמעות"], ...ASK.map((q): Row => [q.name, `${q.q} ${q.o.map((o, i) => `${i}=${o}`).join(", ")}`]), [SAT.name, `${SAT.q} ${SAT.o.map((o, i) => `${i}=${o}`).join(", ")}. נשאלת רק במדידה חוזרת`], ["סיבת יציאה", "level=מעבר לרמה 4 ומעלה, moved=מעבר דירה, died=פטירה, asked=לבקשת האדם. ריק: בתוכנית"], ["ימים מההצטרפות", "0 הוא יום ההצטרפות"], ["הגעות עד המדידה", "מספר מפגשים שדווחה בהם הגעה"], ["מסלול ניסוי", `full=${ROUTE.full.name}, step=${ROUTE.step.name}. ריק: לא בניסוי`], ["רמת ליווי במדידה", `full=${CARE.full.name}, light=${CARE.light.name}, pause=${CARE.pause.name}`], ["דקות ליווי עד המדידה", "סכום הזמן שנרשם. לא כל קשר נרשם"], ["שלב שאושר", "1 עד 4, הערכת המלווה. לא מדד תוצאה"]];
