// קליטה מקובץ Excel אמיתי: כמו שהוא נשמר, גם כשאקסל מוחק את האפס בטלפון.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkFile } from "@sal-ishi/engine/intake";
import { mk } from "../../../packages/engine/test/fixture";
import { readXlsx } from "../src/xlsx";

const file = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const read = async (name: string) => checkFile(mk(), await readXlsx(file(name)));

describe("קובץ Excel", () => {
  it.each(["three.xlsx", "three-office.xlsx"])("%s: הגיליון הראשון, עם תאריכים, מרכאות ואפס שאבד", async (name) => {
    const f = await read(name);
    expect(f.missing).toEqual([]);
    expect(f.lines.map((l) => l.errs)).toEqual([[], [], []]);
    expect(f.lines.map((l) => l.ok!.phone)).toEqual(["0505550100", "0505550101", "0505550102"]);
    expect(f.lines[1]!.ok!.last).toBe('בן "צבי", דוד');
    expect(f.lines[2]!.ok!.last).toBe("ורד & <טל>");
    // תיקון שנעשה נאמר, ולא נבלע
    expect(f.lines.map((l) => !!l.zero)).toEqual([false, true, false]);
    expect(f.lines[1]!.ok).toMatchObject({ lang: "עברית", alone: false, mobility: "walk", age: 81, level: 1 });
  });

  it("200 איש נקלטים כולם", async () => {
    const f = await read("setup-200.xlsx");
    expect(f.lines.filter((l) => l.ok)).toHaveLength(200);
  });

  it("קובץ שאינו Excel נדחה עם הסבר", async () => {
    await expect(readXlsx(new TextEncoder().encode("מזהה,שם\n1,א"))).rejects.toThrow("זה לא קובץ Excel");
  });
});
