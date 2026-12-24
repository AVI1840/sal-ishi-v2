// המסלול המודרך מקצה לקצה, במחשב ובטלפון, בלי רשת חיצונית. רץ על מה שנבנה ב-dist/show.
// הרצה: npm run build:show ואז node apps/sal/ops/show.cjs
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "../../../dist/show");
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const srv = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/^\/$/, "/index.html"));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPE[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});

async function main() {
  await new Promise((ok) => srv.listen(8141, "127.0.0.1", ok));
  const browser = await chromium.launch();
  const bad = [];
  try {
    for (const [size, viewport] of Object.entries({ desktop: { width: 1280, height: 850 }, phone: { width: 390, height: 844 } })) {
      const p = await (await browser.newContext({ viewport })).newPage();
      p.setDefaultTimeout(30000);
      p.on("pageerror", (e) => bad.push(`${size}: ${e.message}`));
      await p.route(/^(?!http:\/\/127\.0\.0\.1:8141|data:)/, (route) => route.abort());
      await p.goto("http://127.0.0.1:8141/");
      const main = (name) => p.getByRole("button", { name }).click();
      await main("לבנות לחיים שבוע");
      // שלוש בחירות, בונים שבוע, קופצים שבועיים, מסבירים למה לא הגיעו
      const picks = p.locator(".pn button[aria-pressed]");
      for (let i = 0; i < 3; i++) await picks.nth(i).click();
      await main("לבנות את השבוע");
      await main("לקפוץ שבועיים קדימה");
      await p.locator(".talk .rs button").first().click();
      // המלווה בוחרת הצעה, ואז עוברים לרשות
      await p.locator("button.idea").first().click();
      await main("ומה הרשות רואה?");
      // ההחלטה של הרשות, ואחריה התמונה של המדינה
      await p.locator(".al .btn").click();
      await main("ומה המדינה רואה?");
      await main("לסיכום");
      await p.getByRole("button", { name: "להתחיל מחדש" }).waitFor();
      console.log(`${size}: המסלול הושלם`);
    }
  } finally { await browser.close(); srv.close(); }
  if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
  console.log("עבר: המסלול המודרך");
}
main().catch((e) => { console.error(e.message.split("\n").slice(0, 6).join("\n")); srv.close(); process.exit(1); });
