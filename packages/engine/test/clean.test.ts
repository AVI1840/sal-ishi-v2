// המנוע הוא כללים בלבד: בלי סימולציה, בלי דמויות ובלי נתוני תרגול.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { empty, apply } from "../src/rules";

const dir = new URL("../src/", import.meta.url);
const src = fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => [f, fs.readFileSync(new URL(f, dir), "utf8")] as const);
describe("המנוע נקי", () => {
  it("אין בו דמות, שכונה או מפעיל בדויים, ואין מודל הגעה", () => {
    for (const [f, t] of src) expect(/HAIM|RONIT|רונית|תהל|פסגת זאב|עמותת שכנים|att3|COMP_NAMES|guided|הגפן 12/.exec(t)?.[0], f).toBeUndefined();
    expect(src.map((x) => x[0])).not.toContain("sim.ts");
  });
  it("הוא לא תלוי בנתוני התרגול, במסך או בשרת", () => {
    for (const [f, t] of src) for (const m of t.matchAll(/from "([^"]+)"/g)) expect(m[1]!.startsWith("./") || m[1] === "../../core/seed/seed_data_catalog_v0.4.json", `${f}: ${m[1]}`).toBe(true);
  });
  it("יום שעובר לא ממציא דבר", () => {
    const w = empty(10);
    apply(w, { t: "tick", days: 30 });
    expect(w).toEqual({ ...empty(10), day: 40 });
  });
});
