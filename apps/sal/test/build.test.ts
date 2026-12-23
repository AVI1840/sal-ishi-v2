// תנאי הסיום של חבילה 1, על בנייה אמיתית של שני מצבי ההרצה.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BANNED, dirty } from "../../../scripts/clean.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sal-build-"));
const root = path.resolve(import.meta.dirname, "..");
const make = async (to: string, api: boolean) => {
  const old = process.env.VITE_API;
  if (api) process.env.VITE_API = "1"; else delete process.env.VITE_API;
  await build({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "error", mode: "production", build: { outDir: path.join(tmp, to), emptyOutDir: true } });
  if (old === undefined) delete process.env.VITE_API; else process.env.VITE_API = old;
};
beforeAll(async () => { await make("link", false); await make("server", true); }, 120_000);
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("הבנייה של מסכי העבודה נקייה מהדגמה", () => {
  it("גרסת הקישור", () => expect(dirty(path.join(tmp, "link"))).toEqual([]));
  it("גרסת השרת, וגם בלי נתוני תרגול", () => expect(dirty(path.join(tmp, "server"), { practice: false })).toEqual([]));
  it("אין תמונות של דמויות", () => {
    for (const d of ["link", "server"]) expect(fs.readdirSync(path.join(tmp, d, "assets")).filter((f) => /^(alone|face|family|friends|ronit)/.test(f))).toEqual([]);
  });
  it("הבדיקה עצמה תופסת: על הקוד של ההדגמה הקיימת היא נכשלת בכל נושא", () => {
    const d = path.join(tmp, "old");
    fs.mkdirSync(d);
    for (const f of ["App.tsx", "store.ts", "engine/sim.ts", "show/Show.tsx", "styles.css", "citizen/words.ts"]) fs.copyFileSync(path.resolve(root, "../live/src", f), path.join(d, f.replaceAll("/", "_").replace(/\.tsx?$/, ".js")));
    expect(new Set(dirty(d).map((x) => x.name))).toEqual(new Set(Object.keys(BANNED)));
  });
});
