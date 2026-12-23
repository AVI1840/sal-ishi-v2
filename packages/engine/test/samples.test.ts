// בנתוני תרגול קולטים רק את קובץ הדוגמה, כדי שאיש לא יעלה אליהם אנשים אמיתיים.
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { checkFile, sample } from "../src/intake";
import { step, type Book } from "../src/step";
import type { Action, Intake } from "../src/types";
import { mk, USERS } from "./fixture";

const go = (rows: Intake[], samplesOnly: boolean) => {
  const w = mk();
  let kept = 0;
  const book: Book = { who: () => undefined, record: () => { kept++; }, samplesOnly };
  const a: Action = { t: "import", nb: "n1", file: "קובץ", rows, bad: 0 };
  return { ...step(w, USERS.coord as User, a, book), kept };
};
const rows = () => checkFile(mk(), sample("n1")).lines.flatMap((l) => (l.ok ? [l.ok] : []));

describe("קליטה בנתוני תרגול", () => {
  it("קובץ הדוגמה נקלט", () => expect(go(rows(), true)).toMatchObject({ ok: true, kept: 1 }));

  it.each([
    ["שם אחר", { first: "ישראלה" }],
    ["טלפון אחר", { phone: "0541234567" }],
    ["מזהה אחר", { ext: "999999999" }],
  ])("שורה עם %s לא נקלטת, ובנתונים אמיתיים כן", (_, change) => {
    const xs = rows();
    xs[0] = { ...xs[0]!, ...change };
    expect(go(xs, true)).toMatchObject({ ok: false, why: "rule", say: "בנתוני תרגול קולטים רק את קובץ הדוגמה", kept: 0 });
    expect(go(xs, false).ok).toBe(true);
  });
});
