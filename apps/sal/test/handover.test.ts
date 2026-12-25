// תוצרי חבילה 7: מדריך לכל תפקיד, נוהל תקלה, תיק מסירה, והפרדה בין המערכת למסלול המודרך.
// המדריכים נבנים מהעזרה שבמסכים, כדי שלא יהיו שתי גרסאות. לעדכון: UPDATE_DOCS=1 npx vitest run test/handover.test.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HELP } from "../src/help";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const files = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => path.join(dir, f));

function guides(): string {
  return [
    "# מדריך לכל תפקיד", "",
    "הקובץ נבנה מהעזרה שבמסכים (`apps/sal/src/help.ts`). לא עורכים אותו ביד. כל תפקיד נכנס בעמוד אחד.", "",
    ...Object.values(HELP).flatMap((h) => [
      `## ${h.name}`, "",
      "**כל יום**", ...h.day.map((x) => `- ${x}`), "",
      "**כל שבוע**", ...h.week.map((x) => `- ${x}`), "",
      "**כשמשהו משתבש**", "", "| מה קרה | מה עושים |", "|---|---|", ...h.ifs.map(([a, b]) => `| ${a} | ${b} |`), "",
    ]),
  ].join("\n");
}

describe("מדריכים", () => {
  it("תואמים לעזרה שבמסכים", () => {
    const file = path.join(root, "docs/field/GUIDES.md");
    if (process.env.UPDATE_DOCS) fs.writeFileSync(file, guides());
    expect(read("docs/field/GUIDES.md")).toBe(guides());
  });
});

describe("תיק המסירה", () => {
  const doc = () => read("docs/field/HANDOVER.md");
  it("מתאר כל משתנה סביבה שהשרת קורא", () => {
    const used = new Set(files("apps/server/src").flatMap((f) => [...read(f).matchAll(/(?:\bE\.|process\.env\.|need\(")([A-Z][A-Z_]+)/g)].map((m) => m[1]!)));
    expect(used.size).toBeGreaterThan(15);
    const missing = [...used].filter((v) => v !== "NODE_ENV" && !doc().includes(`\`${v}\``));
    expect(missing).toEqual([]);
  });
  it("כולל את כל הפרקים, וכל קובץ שהוא מפנה אליו קיים", () => {
    for (const h of ["הקמה", "משתני סביבה", "פעולות והרשאות", "גיבוי ושחזור", "הוספת רשות", "עומס", "מה עוד חסר לייצור"]) expect(doc()).toMatch(new RegExp(`^## .*${h}`, "m"));
    for (const [, f] of doc().matchAll(/\]\((?!http)([^)#]+)\)/g)) expect(fs.existsSync(path.join(root, "docs/field", f!)), f).toBe(true);
  });
  it("יש נוהל תקלה, עם דף נוכחות להדפסה", () => {
    expect(read("docs/field/INCIDENT.md")).toContain("דף נוכחות");
  });
});

describe("המערכת לחוד וההצגה לחוד", () => {
  it("במערכת אין קוד של המסלול המודרך", () => {
    for (const f of files("apps/sal/src")) expect(read(f), f).not.toMatch(/from ["'][^"']*(\/show\/|@sal-ishi\/show)/);
  });
  it("במסלול המודרך אין מעבר אל המערכת", () => {
    for (const f of files("apps/show/src")) expect(read(f), f).not.toMatch(/href=|location\.(href|assign|replace)|window\.open/);
  });
});

describe("מה לא מוצג לפני שיש לו אישור", () => {
  it("אין במסך ההרחבה הערכת עלות ארצית", () => {
    expect(read("apps/sal/src/state/State.tsx")).not.toMatch(/עלות חודשית|s\.cost\b/);
  });
});
