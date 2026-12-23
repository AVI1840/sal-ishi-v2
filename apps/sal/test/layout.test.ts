// כללי העיצוב של תפריט המשתמש בכותרת לא חלים על שום דבר אחר, ובמיוחד לא על תפריט הצד.
// הבדיקה בדפדפן (כל לחצן בתפריט באמת לחיץ) נמצאת ב-ops/nav.cjs.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync(fileURLToPath(new URL("../src/styles.css", import.meta.url)), "utf8");
const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap((m) => m[1]!.split(",").map((x) => x.trim()));

describe("תפריט המשתמש", () => {
  it("כל כלל של .who מוגבל לכותרת או לתפריט הצד", () => {
    const loose = selectors.filter((s) => /^\.who(?![\w-])/.test(s));
    expect(selectors.filter((s) => /\.who(?![\w-])/.test(s)).length).toBeGreaterThan(4);
    expect(loose).toEqual([]);
  });
});
