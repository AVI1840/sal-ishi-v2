// apps/live ו-apps/api קפואים עד שער ההחלפה (CLAUDE.md). הבדיקה משווה אותם לתוכן שיובא.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const want = JSON.parse(fs.readFileSync(new URL("./frozen.json", import.meta.url), "utf8"));
let bad = git("status", "--porcelain", "--", ...Object.keys(want));
for (const [dir, tree] of Object.entries(want)) if (git("rev-parse", `HEAD:${dir}`) !== tree) bad += `\n${dir} השתנה ביחס לגרסה הקפואה`;
if (bad) { console.error(`התיקיות הקפואות השתנו:\n${bad.trim()}`); process.exit(1); }
console.log("התיקיות הקפואות לא השתנו");
