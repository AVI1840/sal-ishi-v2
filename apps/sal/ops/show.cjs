// המסלול המודרך מקצה לקצה, בלי רשת חיצונית. רץ על מה שנבנה ב-dist/show.
// שני מסלולים: בחירה ביד מתוך הסל, ו"לבחור בשבילי". בכל שלב: נגישות, בלי גלילה לרוחב, ובמסך הבחירה מטרות נגיעה של 56 פיקסלים.
// הרצה: npm run build:show ואז node apps/sal/ops/show.cjs
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "../../../dist/show");
const AXE = require.resolve("axe-core/axe.min.js", { paths: [path.resolve(__dirname, "../../..")] });
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const SIZES = { "1920": { width: 1920, height: 1080 }, desktop: { width: 1280, height: 850 }, tablet: { width: 1024, height: 768 }, phone: { width: 390, height: 844 } };
const srv = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split("?")[0])).replace(/^\/$/, "/index.html"));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPE[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
const must = (x, what) => { if (!x) throw new Error(`נכשל: ${what}`); };

async function main() {
  await new Promise((ok) => srv.listen(8141, "127.0.0.1", ok));
  const browser = await chromium.launch();
  const bad = [];
  try {
    for (const [size, viewport] of Object.entries(SIZES)) {
      const p = await (await browser.newContext({ viewport })).newPage();
      p.setDefaultTimeout(30000);
      p.on("pageerror", (e) => bad.push(`${size}: ${e.message}`));
      await p.route(/^(?!http:\/\/127\.0\.0\.1:8141|data:)/, (route) => route.abort());
      await p.clock.install();
      await p.goto("http://127.0.0.1:8141/");
      let taps = 0;
      const tap = async (l) => { taps++; await l.click(); };
      const main = (name) => tap(p.getByRole("button", { name }));
      const look = async (where) => {
        await p.clock.runFor(1500);
        await p.waitForTimeout(300);
        if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE });
        const r = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }));
        for (const v of r.violations) bad.push(`${size}, ${where}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`);
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (wide > 1) bad.push(`${size}, ${where}: גלילה לרוחב ${wide}`);
      };
      const goals = async () => {
        await main("לבנות לחיים שבוע");
        const picks = p.locator(".pn button[aria-pressed]");
        for (let i = 0; i < 3; i++) await tap(picks.nth(i));
        await look("מה חשוב");
        await main("לבחור מהסל");
        await p.locator(".shop .item").first().waitFor();
      };
      const done = () => p.getByRole("button", { name: "זה הסל של חיים" });
      const chosen = () => p.locator(".chosen button");
      /** כרטיס של פעילות מחוץ לבית שאפשר לבחור עכשיו */
      const free = () => p.locator(".shop .item:not(.on)").filter({ hasText: "דקות הליכה" }).filter({ hasNotText: "פעם אחת" }).locator("button:enabled").first();
      /** מהשבוע ועד הסיכום: אותו סיפור בשני המסלולים */
      const story = async () => {
        await p.locator(".sum").waitFor();
        must(/חיים בחר \d+/.test(await p.locator(".sum").innerText()), "משפט הסיכום של הבחירה");
        await look("השבוע");
        await main("לקפוץ שבועיים קדימה");
        await p.clock.runFor(3000);
        await p.locator(".talk .rs button").first().waitFor();
        await look("משהו נעצר");
        await tap(p.locator(".talk .rs button").first());
        await p.clock.runFor(1500);
        await p.locator("button.idea").first().waitFor();
        await look("רונית");
        await tap(p.locator("button.idea").first());
        await p.clock.runFor(2000);
        await look("חיים חזר");
        await main("ומה הרשות רואה?");
        await look("הרשות");
        await tap(p.locator(".al .btn"));
        await p.clock.runFor(5000);
        await look("אחרי ההחלטה");
        await main("ומה המדינה רואה?");
        await look("המדינה");
        await main("לסיכום");
        await p.getByRole("button", { name: "להתחיל מחדש" }).waitFor();
        await look("סיכום");
        // הסוף: מה השתנה אצל חיים. בלי תוצאה "אצל כולם" מנתוני הדגמה, כדי שמבקר לא יקרא אותה כתוצאה אמיתית
        const end = await p.locator(".fin").innerText();
        for (const x of ["אצל חיים: לפני ואחרי", "נתונים בדויים"]) must(end.includes(x), `בסיכום חסר: ${x}`);
        must(!end.includes("אצל כולם") && !end.includes("שמרו על התפקוד העצמאי"), "בסיכום אין תוצאה בדויה של כולם");
        must(!/נשאר לספק|נשאר לבנות/.test(end), "בסיכום אין רשימת מה נשאר לבנות");
        // שום דבר בחזון לא עולה על שכנו
        must(await p.locator(".vis").evaluate((v) => { const k = [...v.firstElementChild.children].map((e) => e.getBoundingClientRect()); const t = [...v.firstElementChild.firstElementChild.children].map((e) => e.getBoundingClientRect()); return k.every((r, i) => !i || r.top >= k[i - 1].bottom) && t.every((r) => r.bottom <= k[0].bottom && r.height > 0); }), "בחזון יש טקסטים שעולים זה על זה");
        // החזון: שירות ציבורי 2.0. רק הזקנה מודגמת, שני התחומים האחרים מסומנים כשלב לבחינה
        const vis = await p.locator(".vis").innerText();
        for (const x of ["מערכת הפעלה משופרת לאזרח בישראל", "שירות ציבורי 2.0", "מגמלה לצמיחה", "מאבטלה לתעסוקה", "מנכות ומוגבלות לעצמאות ושיקום"]) must(vis.includes(x), `בחזון חסר: ${x}`);
        must((await p.locator(".vis li", { hasText: "מודגם כאן" }).count()) === 1, "רק תחום אחד מסומן כמודגם");
        must((await p.locator(".vis li", { hasText: "השלב הבא לבחינה" }).count()) === 2, "שני תחומים מסומנים כשלב לבחינה");
      };

      // מסלול ראשון: בוחרים ביד
      await goals();
      await look("500 נקודות");
      must(await done().isDisabled(), "בלי בחירה אי אפשר להמשיך");
      must((await p.locator(".shop .nope", { hasText: "הקבוצה מלאה" }).count()) === 1, "קבוצה מלאה: כתוב למה");
      must((await p.locator(".shop .item .fit", { hasText: "מתאים לחיים" }).count()) > 0, "מסומן מה מתאים");
      await tap(free());
      await tap(free());
      must((await chosen().count()) === 2, "שתי בחירות בסל");
      const blocked = await p.locator(".shop .nope").count();
      must(blocked > 1, "אחרי בחירה, מה שמתנגש או יקר מדי מוסבר");
      for (const b of await p.locator(".shop .nope").all()) must((await b.locator("xpath=following-sibling::button").isDisabled()), "מה שחסום לא נבחר");
      await tap(chosen().first());
      must((await chosen().count()) === 1, "הסרה בנגיעה אחת");
      await tap(free());
      must(!(await done().isDisabled()), "עם שתי פעילויות ממשיכים");
      await p.waitForTimeout(500);
      const small = await p.evaluate(() => [...document.querySelectorAll(".show>header button, .shop button, .shop input")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 55.5; }).map((e) => `${e.textContent.trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`));
      must(!small.length, `מטרות נגיעה קטנות: ${small.join(", ")}`);
      must(await p.getByRole("button", { name: "מהתחלה" }).isVisible(), "מהתחלה תמיד גלוי");
      await look("סל מלא");
      await tap(done());
      await story();
      must(taps < 25, `מסלול מלא בפחות מ-25 נגיעות, יצאו ${taps}`);
      console.log(`${size}: בחירה ביד, ${taps} נגיעות`);

      // מסלול שני: "לבחור בשבילי"
      await main("להתחיל מחדש");
      taps = 0;
      await goals();
      await main("לבחור בשבילי");
      must((await chosen().count()) >= 2 && !(await done().isDisabled()), "לבחור בשבילי ממלא סל שאפשר להמשיך איתו");
      await look("לבחור בשבילי");
      await tap(done());
      await story();
      must(taps < 25, `יצאו ${taps} נגיעות`);
      console.log(`${size}: לבחור בשבילי, ${taps} נגיעות`);

      // מבקר שהלך: ממסך הבחירה חוזרים אחרי שתי דקות, ומהמצגת רק אחרי עשר
      const hello = p.getByRole("button", { name: "לבנות לחיים שבוע" });
      await main("להתחיל מחדש");
      await goals();
      await p.clock.runFor(110000);
      must(!(await hello.isVisible()), "לפני שתי דקות נשארים");
      await p.clock.runFor(15000);
      must(await hello.isVisible(), "אחרי שתי דקות חוזרים להתחלה");
      await goals();
      must((await chosen().count()) === 0, "מבקר חדש מתחיל מסל ריק");
      await main("לבחור בשבילי");
      await tap(done());
      await p.clock.runFor(180000);
      must(await p.locator(".sum").isVisible(), "במצגת נשארים יותר משתי דקות");
      await p.clock.runFor(430000);
      must(await hello.isVisible(), "אחרי עשר דקות חוזרים להתחלה");
      await p.context().close();
    }
  } finally { await browser.close(); srv.close(); }
  if (bad.length) { console.log(bad.slice(0, 30).join("\n")); process.exit(1); }
  console.log("עבר: המסלול המודרך");
}
main().catch((e) => { console.error(e.message.split("\n").slice(0, 12).join("\n")); srv.close(); process.exit(1); });
