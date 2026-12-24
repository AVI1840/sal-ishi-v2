// קובץ זכאות שני: חדשים, שינויים ושגיאות. שום שינוי לא נבלע, ושום עדכון ידני לא נדרס.
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { checkFile, sample, sampleUpdate, type Checked } from "../src/intake";
import { redo, step, type Book } from "../src/step";
import type { Action, World } from "../src/types";
import { book, mk, USERS } from "./fixture";

const coord = USERS.coord as User;
const take = (w: World, f: Checked, b: ReturnType<typeof book>, samplesOnly = false) => {
  const a: Action = { t: "import", nb: "n1", file: "קובץ", rows: f.lines.flatMap((l) => (l.ok ? [l.ok] : [])), bad: f.lines.filter((l) => l.errs.length && !l.same).length, upd: f.lines.flatMap((l) => (l.upd ? [l.upd] : [])) };
  return step(w, coord, a, { ...(b.b as Book), samplesOnly });
};
const loaded = () => {
  const w = mk();
  const b = book();
  expect(take(w, checkFile(w, sample("n1", 8)), b).ok).toBe(true);
  return { w, b };
};
const csv = (edit: (cells: string[], i: number) => void) => {
  const rows = sample("n1", 8).split("\r\n").map((r) => r.split(","));
  rows.slice(1).forEach(edit);
  return rows.map((r) => r.join(",")).join("\r\n");
};
const who = (w: World, ext: string) => w.people.find((p) => p.ext === ext)!;
const EXT = "P-n1-500";

describe("קליטה שמעדכנת", () => {
  it("אותו קובץ שוב: אין שינויים", () => {
    const { w } = loaded();
    const f = checkFile(w, sample("n1", 8));
    expect(f.lines.filter((l) => l.upd || l.ok)).toHaveLength(0);
    expect(f.lines.filter((l) => l.same)).toHaveLength(7);
  });

  it("טלפון, שם ושפה שהשתנו מוצגים ישן מול חדש, ונקלטים", () => {
    const { w, b } = loaded();
    const f = checkFile(w, csv((c, i) => { if (i === 0) { c[2] = "שקד"; c[6] = "ערבית"; c[7] = "052-765-4321"; } }));
    const line = f.lines[0]!;
    expect(line.changes).toEqual([
      { what: "שם משפחה", from: "אביב", to: "שקד" },
      { what: "שפה", from: "עברית", to: "ערבית" },
      { what: "טלפון", from: "0505550100", to: "0527654321" },
    ]);
    expect(take(w, f, b).say).toBe("נקלטו 0 אנשים חדשים, עודכנו 1. 1 שורות לתיקון");
    expect(who(w, EXT)).toMatchObject({ last: "שקד", lang: "ערבית", phone: "0527654321" });
    const kept = JSON.stringify([b.entries, w.log]);
    for (const x of ["שקד", "0527654321"]) expect(kept).not.toContain(x);
    const again = mk();
    for (const e of b.entries) redo(again, e, b.b.who);
    expect(who(again, EXT)).toEqual(who(w, EXT));
  });

  it("טלפון שהמלווה עדכנה ביד לא נדרס, ונאמר למה", () => {
    const { w, b } = loaded();
    const p = who(w, EXT);
    Object.assign(p, { phone: "0527654321", phoneSet: w.day });
    const line = checkFile(w, sample("n1", 8)).lines[0]!;
    expect([line.upd, line.note]).toEqual([undefined, expect.stringMatching(/עודכן ביד/)]);
    const x = step(w, coord, { t: "import", nb: "n1", file: "ק", rows: [], bad: 0, upd: [{ ext: EXT, phone: "0505550100" }] }, b.b as Book);
    expect([x.ok, who(w, EXT).phone]).toEqual([false, "0527654321"]);
  });

  it("טלפון לא תקין בעדכון הוא שגיאה בשורה, לא שינוי", () => {
    const { w } = loaded();
    const line = checkFile(w, csv((c, i) => { if (i === 0) c[7] = "050"; })).lines[0]!;
    expect([line.upd, line.errs.join()]).toEqual([undefined, expect.stringMatching(/טלפון/)]);
  });

  it("בנתוני תרגול: קובץ העדכון לדוגמה נקלט, ושינוי אחר לא", () => {
    const w = mk();
    const b = book();
    expect(take(w, checkFile(w, sample("n1")), b, true).ok).toBe(true);
    const f = checkFile(w, sampleUpdate("n1"));
    expect([f.lines.filter((l) => l.ok).length, f.lines.filter((l) => l.upd).length, f.lines.some((l) => l.errs.length)]).toEqual([2, 3, true]);
    const x = step(w, coord, { t: "import", nb: "n1", file: "ק", rows: [], bad: 0, upd: [{ ext: EXT, phone: "0541234567" }] }, { ...(b.b as Book), samplesOnly: true });
    expect(x.say).toBe("בנתוני תרגול קולטים רק את קובץ הדוגמה");
    expect(take(w, f, b, true).ok).toBe(true);
  });
});
