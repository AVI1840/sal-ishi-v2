// הסיפור שמסכי העבודה מספרים. רק קלט לסימולציה: סיכוי הגעה, קצב הצטרפות, מקומות בקבוצות.
// חיוב, נוכחות ותשלום נגזרים ממנו באותם כללים. הסיפור הכתוב, היומנים והמסלול המודרך לא עוברים כאן.
export interface Shape {
  /** תוספת לסיכוי ההגעה */
  come(nb: string, day: number): number;
  /** סיכוי יומי להצטרף לעוד פעילות */
  more(nb: string, day: number): number;
  /** מכפלה על הסיכוי להפסיק */
  quit(nb: string, day: number): number;
  /** מקומות בקבוצה, לעומת הגודל שבקטלוג */
  seats(nb: string, tpl: string): number;
  /** האזרח לדוגמה: הפעילויות שלו קבועות, ולא משתנות מעצמן */
  sample: { pid: string; from: number; does: string[] };
}

let on: Shape | null = null;
export const shaping = () => on;
export function shaped<T>(s: Shape, f: () => T): T {
  on = s;
  try {
    return f();
  } finally {
    on = null;
  }
}

/** מ-0 לפני שלושה חודשים, עד 1 בשבועות האחרונים */
const ramp = (d: number) => Math.min(1, Math.max(0, (d + 70) / 60));
/** לכל שכונה: איפה היא עומדת בהתחלה, וכמה היא מתקדמת */
const NB: Record<string, { come: number; lift: number; join: number; quit: number }> = {
  pz: { come: -0.02, lift: 0.21, join: 0.032, quit: 0.45 },
  tm: { come: -0.2, lift: 0.13, join: 0.004, quit: 1.1 },
  bv: { come: -0.08, lift: 0.2, join: 0.016, quit: 0.65 },
  bh: { come: -0.08, lift: 0.2, join: 0.016, quit: 0.65 },
  rm: { come: -0.09, lift: 0.2, join: 0.014, quit: 0.65 },
};
const at = (nb: string) => NB[nb] ?? NB.rm!;
/** מקומות בקבוצות בפסגת זאב, לעומת הקטלוג. מה שלא כתוב נשאר בגודלו, מתמלא ויש אליו המתנה */
const SEATS: Record<string, number> = { club: 1.5, gym: 1.4, walk: 1.4, choir: 1.3, games: 3.5, art: 3.5, memory: 2.6, talkgrp: 3.5, phoneg: 3.5, give: 1.3, phone1: 3.5 };

export const STORY: Shape = {
  come: (nb, d) => at(nb).come + at(nb).lift * ramp(d),
  more: (nb, d) => at(nb).join * ramp(d),
  quit: (nb, d) => 1 - (1 - at(nb).quit) * ramp(d),
  seats: (nb, key) => (nb === "pz" ? (SEATS[key] ?? 1) : 1),
  sample: { pid: "pz-000", from: -100, does: ["walk", "support"] },
};
