// תנאי הסיום של חבילה 1, על הבנייה עצמה: מה שאסור שיגיע למשתמש לא נמצא בקבצים.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
type Built = { text: string; names: string[] };

async function bundle(api: boolean): Promise<Built> {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "sal-build-"));
  const was = { api: process.env.VITE_API, env: process.env.NODE_ENV };
  if (api) process.env.VITE_API = "1";
  else delete process.env.VITE_API;
  process.env.NODE_ENV = "production";
  try {
    await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: out, emptyOutDir: true } });
    const all = fs.readdirSync(out, { recursive: true, encoding: "utf8" }).filter((f) => fs.statSync(path.join(out, f)).isFile());
    return { names: all.map((f) => path.basename(f)), text: all.filter((f) => /\.(js|css|html)$/.test(f)).map((f) => fs.readFileSync(path.join(out, f), "utf8")).join("\n") };
  } finally {
    if (was.api === undefined) delete process.env.VITE_API;
    else process.env.VITE_API = was.api;
    process.env.NODE_ENV = was.env;
    fs.rmSync(out, { recursive: true, force: true });
  }
}

/** מה שהופך מערכת עבודה להדגמה: דמויות, בורר תפקידים, הזזת זמן ופס הסבר */
const DEMO = [
  "הטלפון של חיים", "המקרה של חיים", "חיים, 78", "חיים הצטרף", "מגיע לכל מה שאין בו קושי",
  "היום הבא", "עבר יום", "עבר שבוע",
  "מערכת לדוגמה", "לראות איך זה עובד", "מה רואים כאן", "ניסיון עם משתתפים", "להיכנס לפי תפקיד", "מגמלה לצמיחה",
  'className:"roles"', 'className:"rsel"', 'className:"intro"',
];
/** מה ששייך לנתוני תרגול, ולא נכנס לבנייה שמחוברת לשרת */
const PRACTICE = ["גינה קהילתית", "חוג תנועה של שרה", "סטודיו תנועה", "רונית", "sal-field-1", "נתוני תרגול, האנשים בדויים"];
const CHARACTERS = /^(face|chess|ronit|alone|family|friends)-/;

let browser: Built;
let server: Built;
beforeAll(async () => {
  browser = await bundle(false);
  server = await bundle(true);
}, 180_000);

describe.each([["בדפדפן", () => browser], ["מול השרת", () => server]] as const)("בנייה %s", (_, get) => {
  it("בלי הדגמה: דמויות, בורר תפקידים, הזזת זמן ופס הסבר", () => {
    expect(DEMO.filter((x) => get().text.includes(x))).toEqual([]);
  });
  it("בלי תמונות של דמויות", () => {
    expect(get().names.filter((n) => CHARACTERS.test(n))).toEqual([]);
  });
  it("הגופן הוא Heebo, ו-Rubik רק לערבית ולרוסית", () => {
    expect(get().names.some((n) => n.startsWith("heebo-hebrew"))).toBe(true);
    expect(get().names.some((n) => n.startsWith("rubik-hebrew"))).toBe(false);
    expect(get().names.some((n) => n.startsWith("rubik-arabic"))).toBe(true);
  });
});

describe("שני מצבי ההרצה", () => {
  it("בדפדפן: נשמר בשם משלו, וכתוב שאלה נתוני תרגול", () => {
    expect(browser.text).toContain("sal-field-1");
    expect(browser.text).not.toContain("sal-live-4");
    expect(browser.text).toContain("נתוני תרגול, האנשים בדויים");
  });
  it("מול השרת: בלי נתוני תרגול בכלל", () => {
    expect(PRACTICE.filter((x) => server.text.includes(x))).toEqual([]);
  });
});
