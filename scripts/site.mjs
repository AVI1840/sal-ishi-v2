// מרכיב את האתר הציבורי מהגרסה הזאת: המערכת בשורש, המסלול המודרך ב-show/.
// הגרסה הקודמת יושבת ב-v04/. קישור ישן למסך פנימי (#/...) עובר אליה, באותו מסך.
// שימוש: npm run build:site   התוצאה: dist/site
import { execSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

for (const b of ["build:sal", "build:show"]) execSync(`npm run ${b}`, { stdio: "inherit" });
rmSync("dist/site", { recursive: true, force: true });
cpSync("dist/sal", "dist/site", { recursive: true });
cpSync("dist/show", "dist/site/show", { recursive: true });

const page = "dist/site/index.html";
const html = readFileSync(page, "utf8");
const old = `<script>if (location.hash.startsWith("#/")) location.replace("v04/" + location.hash);</script>`;
if (!html.includes("<head>")) throw new Error("לא נמצא ראש הדף");
writeFileSync(page, html.replace("<head>", `<head>\n    ${old}`));
