import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { User } from "../src/access";
import { ENGINE, perform } from "../src/step";
import { empty } from "../src/world";

const hq: User = { id: "hq", name: "מטה", role: "ops", hq: true };
const vendor: User = { id: "v", name: "מפעיל", role: "provider", prov: "מפעיל א" };
const add = { t: "nbadd", name: "שכונה א", n: 60, opens: 30, lang: "עברית" } as const;

describe("שלב אחד לכל פעולה", () => {
  it("פעולה מותרת נרשמת ומחזירה תשובה", () => {
    const w = empty(0);
    expect(perform(w, hq, add)).toEqual({ ok: true });
    expect(w.nbs).toHaveLength(1);
    expect(ENGINE).toBeGreaterThanOrEqual(1);
  });
  it("פעולה בלי הרשאה נדחית ולא משנה דבר", () => {
    const w = empty(0);
    const before = JSON.stringify(w);
    expect(perform(w, vendor, add)).toEqual({ ok: false, why: "denied" });
    expect(JSON.stringify(w)).toBe(before);
  });
  it("המסכים והשרת לא עוקפים את השלב: אין קריאה ישירה ל-apply או ל-may", () => {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const files = ["apps/sal/src", "apps/server/src"].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(d, f)));
    expect(files.length).toBeGreaterThan(20);
    const bypass = files.filter((f) => /import\s*\{[^}]*\b(apply|may)\b[^}]*\}\s*from\s*"@sal-ishi\//.test(fs.readFileSync(path.join(root, f), "utf8")));
    expect(bypass).toEqual([]);
  });
  it("אין במנוע דמויות, שמות בדויים או סימולציה", () => {
    const dir = fileURLToPath(new URL("../src", import.meta.url));
    const text = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    // "איכות חיים" הוא מושג בסל, ולא השם
    expect([/HAIM|RONIT/, /(?<!איכות )חיים(?![א-ת])/, /רונית/, /COMP_NAMES|makePeople|guided/].filter((x) => x.test(text))).toEqual([]);
  });
});
