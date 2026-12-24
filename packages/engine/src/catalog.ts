// קטלוג השירותים מקובץ: סוג חדש נכנס בלי מפתח. קבוצה שנפתחת שומרת עותק של ההגדרה,
// ולכן עדכון בקטלוג לא משנה מה שכבר פועל.
import seed from "../../core/seed/seed_data_catalog_v0.4.json";
import { CATS, T, TPL } from "./data";
import { parse } from "./intake";
import { csv } from "./reports";
import type { Cat, CatalogRow, Kind, Template, World } from "./types";

export const tplBy = (w: World, key: string): Template | undefined => T[key] ?? w.catalog?.find((t) => t.key === key);
/** כל סוגי השירות: המובנים ומה שנקלט מקובץ */
export const allTpl = (w: World): Template[] => (w.catalog?.length ? [...TPL, ...w.catalog] : TPL);

const KINDS: Record<string, Kind> = { קבוצה: "group", "קבוצה קטנה": "small", פרטני: "single", בבית: "home", מרחוק: "remote", מוצר: "product" };
const KIND_NAME = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v, k])) as Record<Kind, string>;
const DOMAIN: Record<string, Cat> = { שייכות: "belonging", "תפקוד ובריאות": "health_function", חוסן: "resilience", דיגיטציה: "digital", "איכות חיים": "qol", "ערוץ מוצרים": "prevention_products" };
/** תחום לפי השם במערכת, או לפי הקוד והשם בקטלוג המשותף */
const catOf = (x: string): Cat | undefined =>
  (Object.keys(CATS) as Cat[]).find((c) => CATS[c].name === x || CATS[c].short === x) ?? DOMAIN[seed.categories.find((c) => c.code === x)?.domain ?? x];

const COL = {
  code: "קוד", name: "שם", cat: "תחום", kind: "סוג", price: "מחיר למפגש", cap: "מקומות", body: "מאמץ גופני", classes: "חוג", desc: "תיאור",
} as const;
const MUST = ["code", "name", "cat", "kind", "price", "cap"] as const;

export interface CatalogLine {
  n: number;
  raw: string[];
  ok: CatalogRow | null;
  errs: string[];
}
export function checkCatalog(text: string): { missing: string[]; lines: CatalogLine[] } {
  const [head = [], ...rows] = parse(text);
  const at = Object.fromEntries(Object.entries(COL).map(([k, name]) => [k, head.indexOf(name)])) as Record<keyof typeof COL, number>;
  const missing = MUST.filter((k) => at[k] < 0).map((k) => COL[k]);
  if (missing.length) return { missing, lines: [] };
  const seen = new Set<string>();
  return {
    missing: [],
    lines: rows.map((raw, i): CatalogLine => {
      const v = (k: keyof typeof COL) => (at[k] < 0 ? "" : (raw[at[k]] ?? "").trim());
      const errs: string[] = [];
      const code = v("code"), name = v("name"), cat = catOf(v("cat")), kind = KINDS[v("kind")], price = Number(v("price")), cap = Number(v("cap"));
      if (!/^[\w.-]{1,20}$/.test(code)) errs.push("קוד באותיות לטיניות, ספרות, נקודה או מקף");
      else if (seen.has(code)) errs.push("הקוד מופיע פעמיים בקובץ");
      seen.add(code);
      if (name.length < 2 || name.length > 60) errs.push("חסר שם");
      if (!cat) errs.push(`תחום לא מוכר: ${v("cat") || "ריק"}`);
      if (!kind) errs.push(`סוג לא מוכר: ${v("kind") || "ריק"}`);
      if (!(price >= 1 && price <= 2000)) errs.push("חסר מחיר בין 1 ל-2000");
      if (!(Number.isInteger(cap) && cap >= 1 && cap <= 500)) errs.push("מקומות: מספר בין 1 ל-500");
      if (errs.length) return { n: i + 2, raw, errs, ok: null };
      // כשלא נאמר, תחום הבריאות נחשב מאמץ גופני: כך שאלת הבטיחות לא נעקפת
      const body = v("body") === "כן" || (v("body") !== "לא" && cat === "health_function" && kind !== "product");
      return { n: i + 2, raw, errs, ok: { code, name, cat: cat!, kind: kind!, price, cap, body, classes: v("classes") === "כן", desc: v("desc").slice(0, 200) } };
    }),
  };
}

/** הגדרה מלאה משורה. מה שלא בקובץ (מטרות, חסמים, תמונה) נלקח משירות מובנה דומה */
export function template(r: CatalogRow): Template {
  const like = TPL.find((t) => t.cat === r.cat && t.kind === r.kind) ?? TPL.find((t) => t.cat === r.cat) ?? TPL[0]!;
  return {
    key: `c-${r.code}`, name: r.name, short: r.name, cat: r.cat, kind: r.kind, tier: r.cat === "qol" ? "qol" : r.classes ? "classes" : "core", desc: r.desc ?? "", price: r.price, cap: r.cap,
    goals: like.goals, hard: like.hard, helps: like.helps, prev: like.prev, img: like.img, walker: !r.body && like.walker, body: r.body,
  };
}

const CAP: Record<Kind, number> = { group: 20, small: 10, single: 1, home: 20, remote: 30, product: 500 };
const FORMAT: Record<string, Kind> = { קבוצתי: "group", "קבוצתי או פרטני": "group", פרטני: "single", מרחוק: "remote", דיגיטלי: "remote", מוצר: "product", משלוח: "product", שובר: "product" };
/** קובץ התחלה מהקטלוג המשותף של הפרויקט. המחיר ריק: ממלאים רק את מה שמפעילים */
export function catalogFile(): string {
  return csv([
    Object.values(COL),
    ...seed.service_types.map((s) => {
      const cat = catOf(s.category)!, kind = FORMAT[s.format] ?? "group";
      return [s.id, s.name, CATS[cat].name, KIND_NAME[kind], "", CAP[kind], cat === "health_function" && kind !== "product" ? "כן" : "לא", "לא", ""];
    }),
  ]);
}
