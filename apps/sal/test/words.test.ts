import fs from "fs";
import { describe, expect, it } from "vitest";
import { make } from "../src/citizen/text";
import { AR, RU } from "../src/citizen/words";
import "../src/practiceNames";
import { BARRIERS, CATS, GOALS, TPL } from "@sal-ishi/engine/data";
import { NOPE } from "@sal-ishi/engine/fit";
import { recommend } from "@sal-ishi/engine/match";
import { create } from "@sal-ishi/practice/story";
import { DOW, MONTHS } from "@sal-ishi/engine/util";

/** כל מה שמסך האזרח מציג, מתוך הקוד עצמו */
export function keys(): string[] {
  const src = ["Citizen", "Sheets", "Views", "ActivityCard"].map((f) => fs.readFileSync(new URL(`../src/citizen/${f}.tsx`, import.meta.url), "utf8")).join("\n");
  const out = new Set<string>();
  for (const m of src.matchAll(/\bx\(\s*"((?:[^"\\]|\\.)*)"/g)) out.add(m[1]!);
  for (const m of src.matchAll(/\? "([^"]*[א-ת][^"]*)" : "([^"]*[א-ת][^"]*)"/g)) { out.add(m[1]!); out.add(m[2]!); }
  for (const t of TPL) { out.add(t.name); out.add(t.short); out.add(t.desc); }
  for (const g of Object.values(GOALS)) out.add(g.self);
  for (const b of Object.values(BARRIERS)) out.add(b.self);
  for (const c of Object.values(CATS)) { out.add(c.name); out.add(c.short); }
  // שמות הלשוניות והסינון המהיר נמצאים ברשימות, ולא בתוך x()
  for (const k of ["ראשי", "הסל שלי", "אני", "לבחור", "השבוע שלי", "קרוב לבית", "בלי לצאת", "בבוקר", "יש מקום", "חסרות {n} נקודות החודש"]) out.add(k);
  for (const d of [...DOW, ...MONTHS]) out.add(d);
  for (const n of Object.values(NOPE)) out.add(n.self);
  for (const k of ["היום", "מחר", "מחרתיים", "אתמול", "ביום {d}", "{d}, {n}", "לפני {n} ימים", "לפני {n} שבועות", "לפני {n} חודשים", "{c} הציעה, כי {d}", "בחרת בזה, כי {d}", "חשוב לך {d}", "אמרת שחשוב לך {d}", "אישרת", "טוב", "בסדר", "לא טוב", "חסרות {n} נקודות החודש", "באותה שעה עם {d}"]) out.add(k);
  return [...out].filter((k) => /[א-ת]/.test(k) || k === "ChevronLeft" || k === "he-IL");
}
if (process.env.LIST) fs.writeFileSync(process.env.LIST, keys().join("\n"));

describe("ערבית ורוסית, טיוטה", () => {
  it("לכל טקסט במסך האזרח יש תרגום, עם אותם משתנים", () => {
    const vars = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
    for (const [n, T] of [["ar", AR], ["ru", RU]] as const) {
      expect(keys().filter((k) => T[k] === undefined), n).toEqual([]);
      for (const k of Object.keys(T)) expect(vars(T[k]!), `${n}: ${k}`).toBe(vars(k));
      expect(Object.values(T).filter((v) => /[א-ת]/.test(v)), n).toEqual([]);
    }
  });
  it("משפט שהמנוע הרכיב מתורגם חלק אחר חלק", () => {
    expect(make("ru").b("רונית הציעה, כי חשוב לך לפגוש אנשים. אישרת.")).not.toMatch(/[א-ת]/);
    const w = create();
    for (const p of w.people.slice(0, 40)) for (const m of recommend(w, p, 3)) for (const l of ["ar", "ru"] as const) expect(make(l).b(m.why)).not.toMatch(/[א-ת]/);
    expect(make("he").b("רונית הציעה.")).toBe("רונית הציעה.");
  });
});
