// סריקת נגישות אוטומטית (WCAG 2.1 A ו-AA) של כל מסך בתפריט, לכל תפקיד, במחשב ובטלפון, ושל חלון התשלום ושל האימות.
// לא מחליפה בדיקה עם קורא מסך ועם משתמשים. הרצה: npm run build:sal-single ואז node apps/sal/ops/a11y.cjs
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const page = "file://" + path.resolve(__dirname, "../../../dist/sal-single/index.html");
const AXE = require.resolve("axe-core/axe.min.js", { paths: [path.resolve(__dirname, "../../..")] });
const SIZES = { desktop: { width: 1280, height: 850 }, phone: { width: 390, height: 844 } };

async function main() {
  const browser = await chromium.launch();
  const found = new Map();
  let screens = 0;
  const check = async (p, where) => {
    await p.waitForTimeout(350);
    if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE });
    const r = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }));
    screens++;
    for (const v of r.violations) {
      const x = found.get(v.id) ?? found.set(v.id, { help: v.help, impact: v.impact, where: new Set(), nodes: [] }).get(v.id);
      x.where.add(where);
      if (x.nodes.length < 3) x.nodes.push(v.nodes[0].html.slice(0, 160));
    }
  };
  try {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const ctx = await browser.newContext({ viewport });
      await ctx.setOffline(true);
      const p = await ctx.newPage();
      p.setDefaultTimeout(20000);
      await p.clock.setFixedTime(new Date("2027-01-03T10:00:00"));
      await p.goto(page);
      await p.locator(".enter button").first().waitFor();
      await check(p, `${size}: כניסה`);
      const roles = [...new Set(await p.locator(".enter button b").allTextContents())];
      for (const role of roles) {
        await p.evaluate(() => { sessionStorage.clear(); });
        await p.goto(page);
        // תפקידים שאינם אחת משש הדלתות נמצאים תחת "עוד תפקידים"
        if (!(await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).isVisible())) await p.locator(".others summary").click();
        await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).click();
        await p.waitForSelector(".ws nav button, .cz nav button");
        const nav = p.locator(".ws>nav>button, .cz nav button").filter({ visible: true });
        const names = (await nav.allInnerTexts()).map((x) => x.split("\n")[0].trim()).filter(Boolean);
        for (const name of names.length ? names : [""]) {
          if (name === "עוד") continue;
          // דלת שנפתחת בעמוד פנימי: בטלפון העמוד הזה חוזר אל "עוד" אחרי שעוברים ממנו
          if (name && !(await nav.filter({ hasText: name }).count())) {
            await p.locator(".ws>nav>button", { hasText: "עוד" }).click();
            await p.locator(".ws").getByRole("button", { name }).filter({ visible: true }).last().click();
          } else if (name) await nav.filter({ hasText: name }).first().click();
          await check(p, `${size}: ${role}, ${name}`);
        }
        const pay = p.getByRole("button", { name: /פירוק הסכום/ }).first();
        if (await pay.isVisible().catch(() => false)) { await pay.click(); await check(p, `${size}: ${role}, פירוק סכום`); await p.keyboard.press("Escape"); }
        const verify = p.locator("[data-verify]");
        if (await verify.count()) { await nav.first().click(); await verify.first().click(); await check(p, `${size}: ${role}, אימות`); await p.keyboard.press("Escape"); }
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
  const list = [...found].map(([id, x]) => ({ id, impact: x.impact, help: x.help, where: [...x.where], nodes: x.nodes }));
  if (process.env.A11Y_OUT) fs.writeFileSync(process.env.A11Y_OUT, JSON.stringify({ screens, violations: list }, null, 1));
  for (const v of list) console.log(`${v.impact} ${v.id}: ${v.help}\n  ${v.where.slice(0, 4).join(" | ")}${v.where.length > 4 ? ` ועוד ${v.where.length - 4}` : ""}\n  ${v.nodes.join("\n  ")}`);
  console.log(`${screens} מסכים נסרקו, ${list.length} סוגי ליקויים`);
  if (list.length) process.exit(1);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
