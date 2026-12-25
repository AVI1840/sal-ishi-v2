// השפה של מסך האזרח. העברית היא המקור, ומה שאין לו תרגום מוצג בעברית.
import { createContext, useContext, useMemo } from "react";
import { DOW } from "@sal-ishi/engine/util";
import type { Service } from "@sal-ishi/engine/types";
import { AR, RU } from "./words";

export type LangId = "he" | "ar" | "ru";
export const LANGS: Record<LangId, { name: string; dir: "rtl" | "ltr"; code: string }> = { he: { name: "עברית", dir: "rtl", code: "he" }, ar: { name: "العربية", dir: "rtl", code: "ar" }, ru: { name: "Русский", dir: "ltr", code: "ru" } };
export const Lang = createContext<LangId>("he");
type V = Record<string, string | number>;
export interface X {
  (s: string, v?: V): string;
  /** משפט שהמנוע הרכיב: מתורגם חלק אחר חלק */
  b: (s: string) => string;
}
const fill = (s: string, v?: V) => (v ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? "")) : s);
/** תבניות עם מספר או תאריך, שהמנוע כותב מוכנות */
const PAT: [RegExp, string, string[]][] = [
  [/^לפני (\d+) ימים$/, "לפני {n} ימים", ["n"]], [/^לפני (\d+) שבועות$/, "לפני {n} שבועות", ["n"]], [/^לפני (\d+) חודשים$/, "לפני {n} חודשים", ["n"]],
  [/^(\d+) דקות הליכה מהבית$/, "{n} דקות הליכה", ["n"]], [/^ביום (.+)$/, "ביום {d}", ["d"]], [/^([^,]+), (\d+\.\d+)$/, "{d}, {n}", ["d", "n"]],
  [/^חסרות (\d+) נקודות החודש$/, "חסרות {n} נקודות החודש", ["n"]], [/^אפשר שוב בעוד (\d+) ימים$/, "אפשר שוב בעוד {n} ימים", ["n"]], [/^באותה שעה עם (.+)$/, "באותה שעה עם {d}", ["d"]],
  [/^אמרת שחשוב לך (.+)$/, "אמרת שחשוב לך {d}", ["d"]], [/^(.+) הציעה, כי (.+)$/, "{c} הציעה, כי {d}", ["c", "d"]], [/^בחרת בזה, כי (.+)$/, "בחרת בזה, כי {d}", ["d"]], [/^(.+) הציעה$/, "{c} הציעה", ["c"]], [/^חשוב לך (.+)$/, "חשוב לך {d}", ["d"]],
  [/^מדברים שם גם (.+)$/, "מדברים שם גם {d}", ["d"]],
];
export function make(l: LangId): X {
  if (l === "he") return Object.assign((s: string, v?: V) => fill(s, v), { b: (s: string) => s });
  const T = l === "ar" ? AR : RU;
  const x = (s: string, v0?: V): string => {
    // גם שם או שירות שנכנס לתוך משפט מתורגם, אם יש לו תרגום
    const v = v0 && Object.fromEntries(Object.entries(v0).map(([k, q]) => [k, typeof q === "string" ? (T[q] ?? q) : q]));
    const t = T[s];
    if (t !== undefined) return fill(t, v);
    if (!v) for (const [re, key, names] of PAT) { const m = re.exec(s); if (m && T[key] !== undefined) return fill(T[key]!, Object.fromEntries(names.map((n, i) => [n, x(m[i + 1]!)]))); }
    return fill(s, v);
  };
  return Object.assign(x, { b: (s: string) => s.split(". ").map((q) => { const dot = q.endsWith("."); return x(dot ? q.slice(0, -1) : q) + (dot ? "." : ""); }).join(". ") });
}
export function useT(): X {
  const l = useContext(Lang);
  return useMemo(() => make(l), [l]);
}
/** באילו ימים ובאיזו שעה. מוצר: ביקור אחד */
export const daysText = (x: X, s: Service) => (s.hour ? x(s.days.length > 1 ? "ימי {d}, {h}" : "יום {d}, {h}", { d: s.days.map((d) => x(DOW[d]!)).join(x(" ו")), h: s.hour }) : x("ביקור אחד בבית"));
