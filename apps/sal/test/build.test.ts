// תנאי הסיום של חבילה 1, על הבנייה עצמה: מה שאסור שיגיע למשתמש לא נמצא בקבצים.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
type Built = { text: string; names: string[] };

function read(out: string): Built {
  const all = fs.readdirSync(out, { recursive: true, encoding: "utf8" }).filter((f) => fs.statSync(path.join(out, f)).isFile());
  return { names: all.map((f) => path.basename(f)), text: all.filter((f) => /\.(js|css|html)$/.test(f)).map((f) => fs.readFileSync(path.join(out, f), "utf8")).join("\n") };
}

async function bundle(api: boolean): Promise<Built> {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "sal-build-"));
  const was = { api: process.env.VITE_API, env: process.env.NODE_ENV };
  if (api) process.env.VITE_API = "1";
  else delete process.env.VITE_API;
  process.env.NODE_ENV = "production";
  try {
    await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "silent", build: { outDir: out, emptyOutDir: true } });
    return read(out);
  } finally {
    if (was.api === undefined) delete process.env.VITE_API;
    else process.env.VITE_API = was.api;
    process.env.NODE_ENV = was.env;
    fs.rmSync(out, { recursive: true, force: true });
  }
}

/** מה שהופך מערכת עבודה להדגמה, לפי נושא */
const DEMO: Record<string, string[]> = {
  "דמויות הדגמה": ["הטלפון של חיים", "המקרה של חיים", "חיים, 78", "חיים הצטרף", "מגיע לכל מה שאין בו קושי"],
  "בורר תפקידים": ["להיכנס לפי תפקיד", 'className:"roles"', 'className:"rsel"'],
  "הזזת זמן": ["היום הבא", "עבר יום", "עבר שבוע"],
  "פס הסבר": ["מה רואים כאן", 'className:"intro"'],
  "מסלול מודרך וניסיון": ["מערכת לדוגמה", "לראות איך זה עובד", "ניסיון עם משתתפים", "מגמלה לצמיחה"],
};
const found = (text: string) => Object.values(DEMO).flat().filter((x) => text.includes(x));
/** מה ששייך לנתוני תרגול, ולא נכנס לבנייה שמחוברת לשרת */
const PRACTICE = ["גינה קהילתית", "חוג תנועה של שרה", "סטודיו תנועה", "רונית", "sal-field-1", "נתוני תרגול. האנשים והמספרים בדויים"];
const CHARACTERS = /^(face|chess|ronit|alone|family|friends)-/;

let browser: Built;
let server: Built;
beforeAll(async () => {
  browser = await bundle(false);
  server = await bundle(true);
}, 180_000);

describe.each([["בדפדפן", () => browser], ["מול השרת", () => server]] as const)("בנייה %s", (_, get) => {
  it("בלי הדגמה: דמויות, בורר תפקידים, הזזת זמן ופס הסבר", () => {
    expect(found(get().text)).toEqual([]);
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
    expect(browser.text).toContain("נתוני תרגול. האנשים והמספרים בדויים");
  });
  it("מול השרת: בלי נתוני תרגול בכלל", () => {
    expect(PRACTICE.filter((x) => server.text.includes(x))).toEqual([]);
  });
});

// בדיקה שלא יכולה להיכשל לא שווה כלום: אותה סריקה על הגרסה הקיימת חייבת לתפוס בכל נושא
describe("הסריקה עצמה תופסת", () => {
  let old: Built;
  beforeAll(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "sal-old-"));
    try {
      execFileSync("npx", ["vite", "build", "--outDir", out, "--emptyOutDir", "--logLevel", "error"], { cwd: path.join(root, "../live"), env: { ...process.env, NODE_ENV: "production", VITE_API: "" }, stdio: "pipe" });
      old = read(out);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }, 180_000);
  it.each(Object.keys(DEMO))("בגרסה הקיימת נמצא: %s", (name) => expect(DEMO[name]!.filter((x) => old.text.includes(x))).not.toEqual([]));
  it("ונמצאות בה תמונות של דמויות", () => expect(old.names.some((n) => CHARACTERS.test(n))).toBe(true));
});
