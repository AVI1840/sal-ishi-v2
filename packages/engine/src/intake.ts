// קליטת קובץ זכאות: קריאה, בדיקה של כל שורה, והסבר ברור למה שלא נקלט. בלי ניחושים ובלי תיקון שקט.
import type { Intake, Person, Update, World } from "./types";
import { date, dm } from "./util";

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
  /** כבר בתוכנית, ומשהו השתנה. רק השדות שהשתנו. רמה 4 ומעלה: יציאה */
  upd?: Update;
  /** מה השתנה, ישן מול חדש, להצגה לפני האישור */
  changes?: { what: string; from: string; to: string }[];
  /** שינוי שבקובץ ולא ייקלט, ולמה */
  note?: string;
  /** המזהה, כשהשורה היא של אדם שכבר בתוכנית */
  ext?: string;
  /** כבר בתוכנית ושום דבר לא השתנה. לא נקלט שוב, ואין מה לתקן */
  same?: boolean;
  /** לטלפון נוסף 0 בהתחלה, כי אקסל מוחק אותו כשהתא הוא מספר */
  zero?: boolean;
  errs: string[];
}
export interface Checked {
  head: string[];
  missing: string[];
  lines: Line[];
}
const D = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/;
const GENDER: Record<string, "m" | "f"> = { ז: "m", זכר: "m", m: "m", נ: "f", נקבה: "f", f: "f" };
const MOB: Record<string, Intake["mobility"]> = { הליכון: "walker", בבית: "home", "בבית בלבד": "home", הולך: "walk" };
const MOB_NAME: Record<Intake["mobility"], string> = { walk: "הולך", walker: "הליכון", home: "בבית" };
const digits = (x: string) => x.replace(/[^\d]/g, "");
const PHONE = /^0\d{8,9}$/;
/** אקסל שומר טלפון נייד כמספר ומוחק את ה-0. רק בתבנית הזאת אין ספק, ואומרים שתוקן */
const lost = (x: string) => /^5\d{8}$/.test(x);
const phoneOf = (raw: string) => { const x = digits(raw); return lost(x) ? `0${x}` : x; };

/** אדם שכבר בתוכנית: מה השתנה בקובץ מול התיק. שדה ריק בקובץ לא משנה */
function compare(p: Person, v: (c: Col) => string) {
  const upd: Update = { ext: p.ext! };
  const changes: NonNullable<Line["changes"]> = [];
  const errs: string[] = [];
  let note: string | undefined;
  const add = <K extends keyof Update>(k: K, what: string, to: Update[K], from: string, shown: string) => { upd[k] = to; changes.push({ what, from, to: shown }); };
  for (const [k, what] of [["first", "שם פרטי"], ["last", "שם משפחה"]] as const) if (v(k) && p[k] && v(k) !== p[k]) add(k, what, v(k), p[k], v(k));
  const lv = v("level");
  if (lv && !(Number.isInteger(+lv) && +lv >= 1 && +lv <= 6)) errs.push(`רמה ${lv} לא תקינה`);
  else if (lv && +lv !== p.level) add("level", "רמת סיעוד", +lv, String(p.level), lv);
  if (v("lang") && v("lang") !== p.lang) add("lang", "שפה", v("lang"), p.lang, v("lang"));
  const phone = phoneOf(v("phone"));
  if (v("phone") && !PHONE.test(phone)) errs.push("טלפון לא תקין");
  else if (phone && phone !== p.phone) {
    if (p.phoneSet === undefined) add("phone", "טלפון", phone, p.phone ?? "", phone);
    else note = `הטלפון עודכן ביד ב-${dm(p.phoneSet)}, ונשאר`;
  }
  const alone = v("alone") === "כן" ? true : v("alone") === "לא" ? false : undefined;
  if (alone !== undefined && alone !== p.alone) add("alone", "גר לבד", alone, p.alone ? "כן" : "לא", v("alone"));
  const mob = MOB[v("mobility")];
  if (mob && mob !== p.mobility) add("mobility", "ניידות", mob, MOB_NAME[p.mobility], MOB_NAME[mob]);
  return { upd, changes, errs, note };
}

export function checkFile(w: World, text: string): Checked {
  const [head = [], ...rows] = parse(text);
  const at = {} as Record<Col, number>;
  for (const c of IDS) at[c] = head.findIndex((h) => h === COLS[c].name || COLS[c].also.includes(h.toLowerCase()));
  const missing = IDS.filter((c) => COLS[c].must && at[c] < 0).map((c) => COLS[c].name);
  if (missing.length) return { head, missing, lines: [] };
  const have = new Map(w.people.flatMap((p) => (p.ext ? [[p.ext, p] as [string, Person]] : [])));
  const left = new Set((w.past ?? []).map((p) => p.ext).filter(Boolean));
  const seen = new Set<string>();
  const now = date(w.day).getTime();
  const lines = rows.map((raw, i): Line => {
    const v = (c: Col) => (at[c] < 0 ? "" : (raw[at[c]] ?? ""));
    const errs: string[] = [];
    const ext = v("ext");
    const old = have.get(ext);
    if (old && !seen.has(ext)) {
      seen.add(ext);
      const x = compare(old, v);
      // שורה עם שגיאה לא נקלטת בחלקים
      if (x.errs.length) return { n: i + 2, raw, errs: x.errs, ok: null };
      if (x.changes.length) return { n: i + 2, raw, errs, ok: null, upd: x.upd, ext, changes: x.changes, ...(x.note ? { note: x.note } : {}) };
      return { n: i + 2, raw, errs: x.note ? [] : ["כבר נקלט בעבר"], ok: null, ...(x.note ? { note: x.note, ext } : { same: true }) };
    }
    if (!ext) errs.push("חסר מזהה");
    else if (/^\d{9}$/.test(ext)) errs.push("נראה כמו מספר זהות. נדרש מזהה פנימי");
    else if (seen.has(ext)) errs.push("מופיע פעמיים בקובץ");
    else if (have.has(ext)) errs.push("כבר נקלט בעבר");
    else if (left.has(ext)) errs.push("יצא מהתוכנית. חזרה נעשית עם הרכז");
    seen.add(ext);
    if (!v("first") || !v("last")) errs.push("חסר שם");
    const g = GENDER[v("g")];
    if (!g) errs.push("מין לא ברור");
    const age = Number(v("age"));
    if (!Number.isInteger(age) || age < 60 || age > 115) errs.push(`גיל לא סביר: ${v("age") || "ריק"}`);
    const level = Number(v("level"));
    if (![1, 2, 3].includes(level)) errs.push(`רמה ${v("level") || "ריקה"} לא נכללת בתוכנית`);
    const phone = phoneOf(v("phone"));
    if (!PHONE.test(phone)) errs.push("טלפון לא תקין");
    const m = D.exec(v("until"));
    const d = m ? Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!) : NaN;
    if (!m || new Date(d).getUTCDate() !== +m[1]!) errs.push("תאריך תוקף לא תקין");
    else if (d < now) errs.push(`הזכאות פגה ב-${v("until")}`);
    const mob = MOB[v("mobility")] ?? "walk";
    return { n: i + 2, raw, errs, ...(lost(digits(v("phone"))) ? { zero: true } : {}), ok: errs.length ? null : { ext, first: v("first"), last: v("last"), g: g!, age, level: level as 1 | 2 | 3, lang: v("lang") || "עברית", phone, alone: v("alone") === "כן", mobility: mob } };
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

/** אותו קובץ חודש אחר כך: שני טלפונים ורמה אחת השתנו, ונוספו שני אנשים */
export function sampleUpdate(nb: string): string {
  const rows = sample(nb, 32).split("\r\n");
  const set = (i: number, col: number, v: string) => { const c = rows[i]!.split(","); c[col] = v; rows[i] = c.join(","); };
  set(1, 7, "050-555-0201");
  set(2, 7, "050-555-0202");
  set(3, 5, "2");
  return rows.join("\r\n");
}

/** כל השורות והשינויים הם מקובצי הדוגמה של השכונה: אותו מזהה, אותו שם ואותו טלפון */
export function fromSample(nb: string, rows: Intake[], upd: Update[] = []): boolean {
  const files = [sample(nb, 32), sampleUpdate(nb)].flatMap((t) => parse(t).slice(1));
  const key = (ext: string, first: string, last: string, phone: string) => [ext, first, last, digits(phone)].join("|");
  const mine = new Set(files.map((r) => key(r[0] ?? "", r[1] ?? "", r[2] ?? "", r[7] ?? "")));
  const has = (ext: string, col: number, v: string | undefined) => v === undefined || files.some((r) => r[0] === ext && (col === 7 ? digits(r[7] ?? "") : r[col]) === v);
  return rows.every((r) => mine.has(key(r.ext, r.first, r.last, r.phone))) && upd.every((u) => has(u.ext, 1, u.first) && has(u.ext, 2, u.last) && has(u.ext, 7, u.phone));
}
