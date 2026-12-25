// בדפדפן: בכל תפקיד ובשלושה רוחבים, כל לחצן גלוי בתפריט הוא באמת מה שנמצא תחת האצבע.
// הרצה: npm run build:sal-single ואז node apps/sal/ops/nav.cjs
const path = require("node:path");
const { chromium } = require("playwright");
const page = "file://" + path.resolve(__dirname, "../../../dist/sal-single/index.html");
const ROLES = ["מלווה", "מפעיל שירות", "רכזת שכונה", "בקרה כספית", "ניהול ארצי", "הגורם המקצועי", "מדינה"];
(async () => {
  const browser = await chromium.launch();
  const bad = [];
  let seen = 0;
  await Promise.all(ROLES.flatMap((role) => [1440, 1100, 390].map(async (width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 850 } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(30000);
    await p.goto(page);
    // תפקידים שאינם אחת משש הדלתות נמצאים תחת "עוד תפקידים"
    if (!(await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).isVisible())) await p.locator(".others summary").click();
    await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).click();
    await p.waitForSelector(".ws nav button");
    const xs = await p.evaluate(() => [...document.querySelectorAll(".ws>nav>button")].filter((b) => b.offsetParent).map((b) => {
      const q = b.getBoundingClientRect();
      const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { name: b.title || b.textContent, ok: b.contains(hit) };
    }));
    seen += xs.length;
    for (const x of xs) if (!x.ok) bad.push(`${role} ${width}: ${x.name}`);
    await ctx.close();
  })));
  await browser.close();
  console.log(`${seen} לחצנים נבדקו, ${bad.length} מכוסים`);
  for (const x of bad.sort()) console.log("  " + x);
  process.exit(bad.length || !seen ? 1 : 0);
})();
