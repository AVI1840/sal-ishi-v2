// בבנייה של השרת, נתוני התרגול הם קובץ נפרד שנטען רק כשמבקשים הדגמה. בייצור הוא לא נטען.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

/** מה שיש רק בנתוני התרגול */
const PRACTICE = ["רונית", "סטודיו תנועה", "רכזת שכונה א'", "makePeople", "pz-c0"];
let main = "";
let lazy = "";
beforeAll(async () => {
  const { bundle } = (await import("../build.mjs" as string)) as { bundle: (out: string) => Promise<unknown> };
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "sal-server-"));
  try {
    await bundle(out);
    const seen = new Set<string>();
    // מה שנטען תמיד: הקובץ הראשי, ומה שהוא מייבא ישירות
    const follow = (f: string) => {
      if (seen.has(f)) return;
      seen.add(f);
      const text = fs.readFileSync(path.join(out, f), "utf8");
      main += text;
      for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\b[^\n;]*?from\s*"\.\/([^"]+)"/g)) follow(m[1]!);
      for (const m of text.matchAll(/(?:^|\n)\s*import\s*"\.\/([^"]+)"/g)) follow(m[1]!);
    };
    follow("server.mjs");
    lazy = fs.readdirSync(out).filter((f) => !seen.has(f)).map((f) => fs.readFileSync(path.join(out, f), "utf8")).join("\n");
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}, 60_000);

describe("בנייה של השרת", () => {
  it("מה שנטען תמיד לא כולל נתוני תרגול", () => {
    expect(main.length).toBeGreaterThan(50_000);
    expect(PRACTICE.filter((x) => main.includes(x))).toEqual([]);
  });
  it("הם נמצאים בקובץ נפרד", () => expect(PRACTICE.filter((x) => lazy.includes(x))).toEqual(PRACTICE));
});
