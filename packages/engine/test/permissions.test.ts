// טבלת ההרשאות בתיק המסירה נבנית מהכלל עצמו. אם הכלל השתנה והטבלה לא, הבדיקה נכשלת.
// לעדכון: UPDATE_DOCS=1 npx vitest run test/permissions.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { may, type User } from "../src/access";
import { ACTION_NAMES } from "../src/names";
import type { Action } from "../src/types";
import { mk, USERS } from "./fixture";
import { SAMPLES } from "./samples.data";

const COLS: [string, User][] = [
  ["ניהול ארצי", USERS.hq], ["רכז שכונה", USERS.coord], ["מלווה", USERS.comp], ["מפעיל", USERS.vendor], ["בקרה כספית", USERS.fin],
  ["גורם מקצועי", USERS.prof], ["אזרח", USERS.citizen], ["מטה התוכנית", USERS.state],
];
const OLD = new Set(["roll", "pay", "payref", "tick"]);

function table(): string {
  const w = mk();
  w.ops.req = [{ id: "r1", nb: "n1", pid: "p1", at: "hq", st: "open" } as never];
  w.ops.sug = [{ id: "u1", nb: "n1", st: "open" } as never];
  w.ops.cases = [{ id: "k1", nb: "n1" } as never];
  w.ops.asks = [{ id: "f1", svc: "s1" } as never];
  const rows = Object.values(SAMPLES).filter((x) => !OLD.has(x.a.t)).map((x) => {
    const marks = COLS.map(([, u]) => (may(w, u, ("role" in x.a ? { ...x.a, role: u.role } : x.a) as Action) ? "כן" : ""));
    return `| ${ACTION_NAMES[x.a.t]} | \`${x.a.t}\` | ${marks.join(" | ")} |`;
  });
  return [
    "# פעולות והרשאות",
    "",
    "הקובץ נבנה אוטומטית מ-`packages/engine/src/access.ts`. לא עורכים אותו ביד.",
    "\"כן\" פירושו שלתפקיד מותר לבצע את הפעולה על מה שבתחומו: האנשים שלו, הקבוצות שלו או השכונות שלו. מה שלא מסומן, אסור.",
    "מעבר להרשאה, כל פעולה עוברת בדיקת תוכן. למשל, מי שדיווח על מפגש לא מאשר את התשלום עליו.",
    "",
    `| פעולה | קוד | ${COLS.map(([n]) => n).join(" | ")} |`,
    `|---|---|${COLS.map(() => "---").join("|")}|`,
    ...rows.sort(),
    "",
  ].join("\n");
}

describe("טבלת ההרשאות", () => {
  const file = path.resolve(__dirname, "../../../docs/field/PERMISSIONS.md");
  it("תואמת לכלל שבמנוע", () => {
    if (process.env.UPDATE_DOCS) fs.writeFileSync(file, table());
    expect(fs.readFileSync(file, "utf8")).toBe(table());
  });
  it("לכל פעולה יש לפחות תפקיד אחד, חוץ מפעולות ישנות", () => {
    for (const line of table().split("\n").filter((l) => l.startsWith("| ") && l.includes("`"))) expect(line, line).toContain("כן");
  });
});
