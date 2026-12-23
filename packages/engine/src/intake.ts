// קליטת קובץ זכאות: קריאה, בדיקה של כל שורה, והסבר ברור למה שלא נקלט. בלי ניחושים ובלי תיקון שקט.
import type { Intake, World } from "./types";
import { date } from "./util";

type Col = "ext" | "first" | "last" | "g" | "age" | "level" | "lang" | "phone" | "alone" | "mobility" | "until";
export const COLS: Record<Col, { name: string; also: string[]; must: boolean; about: string }> = {
  ext: { name: "מזהה", also: ["מזהה פנימי", "id"], must: true, about: "מזהה פנימי, לא מספר זהות" },
  first: { name: "שם פרטי", also: ["first"], must: true, about: "" },
  last: { name: "שם משפחה", also: ["last"], must: true, about: "" },
  g: { name: "מין", also: ["gender"], must: true, about: "ז או נ" },
  age: { name: "גיל", also: ["age"], must: true, about: "60 ומעלה" },
  level: { name: "רמת סיעוד", also: ["רמה", "level"], must: true, about: "1 עד 3" },
  lang: { name: "שפה", also: ["language"], must: false, about: "ריק: עברית" },
  phone: { name: "טלפון", also: ["phone"], must: true, about: "9 או 10 ספרות" },
  alone: { name: "גר לבד", also: ["alone"], must: false, about: "כן או לא" },
  mobility: { name: "ניידות", also: ["mobility"], must: false, about: "הולך, הליכון או בבית" },
  until: { name: "בתוקף עד", also: ["until"], must: true, about: "תאריך, 31/12/2027" },
};
const IDS = Object.keys(COLS) as Col[];

/** קובץ טבלאי: פסיק, נקודה פסיק או טאב, עם מרכאות. הדבקה מאקסל מגיעה עם טאבים */
export function parse(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const head = t.slice(0, t.indexOf("\n") < 0 ? undefined : t.indexOf("\n"));
  const sep = ["\t", ";", ","].sort((a, b) => head.split(b).length - head.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}

export interface Line {
  n: number;
  raw: string[];
  ok: Intake | null;
  /** כבר בתוכנית, והרמה השתנתה. רמה 4 ומעלה: יציאה */
  upd?: { ext: string; level: number };
  errs: string[];
}
export interface Checked {
  head: string[];
  missing: string[];
  lines: Line[];
}
const D = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/;
export function checkFile(w: World, text: string): Checked {
  const [head = [], ...rows] = parse(text);
  const at = {} as Record<Col, number>;
  for (const c of IDS) at[c] = head.findIndex((h) => h === COLS[c].name || COLS[c].also.includes(h.toLowerCase()));
  const missing = IDS.filter((c) => COLS[c].must && at[c] < 0).map((c) => COLS[c].name);
  if (missing.length) return { head, missing, lines: [] };
  const have = new Map(w.people.flatMap((p) => (p.ext ? [[p.ext, p.level] as [string, number]] : [])));
  const left = new Set((w.past ?? []).map((p) => p.ext).filter(Boolean));
  const seen = new Set<string>();
  const now = date(w.day).getTime();
  const lines = rows.map((raw, i): Line => {
    const v = (c: Col) => (at[c] < 0 ? "" : (raw[at[c]] ?? ""));
    const errs: string[] = [];
    const ext = v("ext");
    const lv = Number(v("level"));
    if (have.has(ext) && !seen.has(ext) && Number.isInteger(lv) && lv >= 1 && lv <= 6 && lv !== have.get(ext)) {
      seen.add(ext);
      return { n: i + 2, raw, errs, ok: null, upd: { ext, level: lv } };
    }
    if (!ext) errs.push("חסר מזהה");
    else if (/^\d{9}$/.test(ext)) errs.push("נראה כמו מספר זהות. נדרש מזהה פנימי");
    else if (seen.has(ext)) errs.push("מופיע פעמיים בקובץ");
    else if (have.has(ext)) errs.push("כבר נקלט בעבר");
    else if (left.has(ext)) errs.push("יצא מהתוכנית. חזרה נעשית עם הרכז");
    seen.add(ext);
    if (!v("first") || !v("last")) errs.push("חסר שם");
    const g = ({ ז: "m", זכר: "m", m: "m", נ: "f", נקבה: "f", f: "f" } as Record<string, "m" | "f">)[v("g")];
    if (!g) errs.push("מין לא ברור");
    const age = Number(v("age"));
    if (!Number.isInteger(age) || age < 60 || age > 115) errs.push(`גיל לא סביר: ${v("age") || "ריק"}`);
    const level = Number(v("level"));
    if (![1, 2, 3].includes(level)) errs.push(`רמה ${v("level") || "ריקה"} לא נכללת בתוכנית`);
    const phone = v("phone").replace(/[^\d]/g, "");
    if (!/^0\d{8,9}$/.test(phone)) errs.push("טלפון לא תקין");
    const m = D.exec(v("until"));
    const d = m ? Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!) : NaN;
    if (!m || new Date(d).getUTCDate() !== +m[1]!) errs.push("תאריך תוקף לא תקין");
    else if (d < now) errs.push(`הזכאות פגה ב-${v("until")}`);
    const mob = ({ הליכון: "walker", בבית: "home", "בבית בלבד": "home" } as Record<string, Intake["mobility"]>)[v("mobility")] ?? "walk";
    return { n: i + 2, raw, errs, ok: errs.length ? null : { ext, first: v("first"), last: v("last"), g: g!, age, level: level as 1 | 2 | 3, lang: v("lang") || "עברית", phone, alone: v("alone") === "כן", mobility: mob } };
  });
  return { head, missing: [], lines };
}

/** קובץ לדוגמה, עם טעויות שקורות באמת. אנשים בדויים */
export function sample(nb: string, k = 30): string {
  const F = ["רחל", "משה", "שרה", "יוסף", "מרים", "דוד", "אסתר", "יעקב", "חנה", "שמעון"];
  const L = ["אביב", "ברקן", "גלעד", "דרור", "הראל", "ורד", "זיו", "חרמון", "טל", "יערי", "כרמל"];
  const rows = [IDS.map((c) => COLS[c].name).join(",")];
  for (let i = 0; i < k; i++) {
    const r = [`P-${nb}-${500 + i}`, F[i % 10]!, L[(i * 7) % 11]!, i % 2 ? "ז" : "נ", String(71 + ((i * 5) % 19)), String(1 + (i % 3)), i % 6 === 4 ? "רוסית" : "עברית", `050-555-0${100 + i}`, i % 3 ? "לא" : "כן", i % 5 === 2 ? "הליכון" : "הולך", "31/12/2027"];
    if (i === 6) r[0] = `P-${nb}-505`;
    if (i === 11) r[7] = "050-55";
    if (i === 17) r[5] = "5";
    if (i === 23) r[10] = "30/11/2026";
    rows.push(r.join(","));
  }
  return rows.join("\r\n");
}

/** כל השורות הן מקובץ הדוגמה של השכונה: אותו מזהה, אותו שם ואותו טלפון */
export function fromSample(nb: string, rows: Intake[]): boolean {
  const key = (ext: string, first: string, last: string, phone: string) => [ext, first, last, phone.replace(/[^\d]/g, "")].join("|");
  const mine = new Set(parse(sample(nb)).slice(1).map((r) => key(r[0] ?? "", r[1] ?? "", r[2] ?? "", r[7] ?? "")));
  return rows.every((r) => mine.has(key(r.ext, r.first, r.last, r.phone)));
}
