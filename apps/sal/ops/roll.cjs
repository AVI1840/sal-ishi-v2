// בדפדפן, ברוחב טלפון: דיווח נוכחות לקבוצה. מודד לחיצות, הקלדות וזמן מסך, בודק מקלדת בלבד ושאין גלילה לצד.
// הרצה: npm run build:sal-single ואז node apps/sal/ops/roll.cjs
const path = require("node:path");
const { chromium } = require("playwright");
const page = "file://" + path.resolve(__dirname, "../../../dist/sal-single/index.html");
(async () => {
  const browser = await chromium.launch();
  const bad = [];
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => bad.push("שגיאה: " + e.message));
    await p.clock.setFixedTime(new Date("2026-12-28T10:00:00"));
    await p.goto(page);
    await p.locator(".enter button").filter({ has: p.locator("b", { hasText: /^מפעיל שירות$/ }) }).click();
    // טופס הנוכחות נפתח בלחיצה
    await p.getByRole("button", { name: "לדווח מי הגיע" }).click();
    await p.waitForSelector(".att .names button");
    return { ctx, p };
  };
  const wide = async (p, where) => {
    const x = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (x > 0) bad.push(`גלילה לצד ב-${where}: ${x}px`);
  };

  // בנגיעה: מספר בחדר, שם לכל אדם שהגיע, שליחה
  {
    const { ctx, p } = await open();
    const card = p.locator(".att").first();
    const names = card.locator(".names button:not([disabled])");
    const total = await names.count();
    const here = Math.min(20, total);
    await wide(p, "פתיחה");
    const start = Date.now();
    let taps = 1;
    await card.locator("input[type=number]").tap();
    await p.keyboard.type(String(here));
    for (let i = 0; i < here; i++) { await names.nth(i).tap(); taps++; }
    const send = card.getByRole("button", { name: "לשלוח" });
    if (await send.isDisabled()) bad.push("השליחה לא פעילה: " + (await card.locator(".send p").textContent()));
    await send.tap();
    taps++;
    await p.getByText(`נשמר, ${here} הגיעו`).first().waitFor();
    const kept = p.locator("section.card", { hasText: `נשמר: ${here} הגיעו` }).first();
    await kept.getByRole("button", { name: "לתקן" }).waitFor();
    await p.waitForTimeout(400);
    const box = await kept.boundingBox();
    if (!box || box.y < 0 || box.y + box.height > 844) bad.push("הכרטיס שנשלח לא נשאר על המסך");
    console.log(`נגיעה: ${here} מתוך ${total} ברשימה, ${taps} נגיעות ו-${String(here).length} הקלדות, ${((Date.now() - start) / 1000).toFixed(1)} שניות מכונה`);
    await wide(p, "אחרי שליחה");
    // המונה בשורה אחת, וההודעה הצפה לא מכסה את השליחה של הקבוצה הבאה
    // הטופס של הקבוצה הבאה סגור עד שפותחים. מודדים את מה שהמפעיל רואה, לא טופס מוסתר
    if (!(await p.locator(".att .count:visible").count())) await p.locator("details.fold summary", { hasText: "מפגש" }).first().click();
    await p.locator(".att .count:visible").first().waitFor();
    const ys = await p.locator(".att .count:visible").first().locator("button, input").evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().top)));
    if (Math.max(...ys) - Math.min(...ys) > 4) bad.push("המונה נשבר ליותר משורה: " + ys.join(","));
    const covered = await p.evaluate(() => [...document.querySelectorAll(".att .send .btn")].some((b) => {
      const q = b.getBoundingClientRect();
      if (q.top < 0 || q.bottom > innerHeight) return false;
      return !!document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest(".said");
    }));
    if (covered) bad.push("ההודעה הצפה מכסה את לחצן השליחה");
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/roll-sent-phone.png" });
    await ctx.close();
  }

  // מקלדת בלבד
  {
    const { ctx, p } = await open();
    const card = p.locator(".att").first();
    const tabTo = async (fits) => {
      for (let i = 1; i <= 200; i++) {
        await p.keyboard.press("Tab");
        if (await p.evaluate(fits)) return i;
      }
      throw new Error("לא הגיעו בעזרת Tab");
    };
    await tabTo(() => document.activeElement.matches(".att input[type=number]"));
    await p.keyboard.type("3");
    for (let i = 0; i < 3; i++) {
      await tabTo(() => document.activeElement.matches('.att .names button:not([disabled])[aria-checked="false"]'));
      await p.keyboard.press("Space");
    }
    await tabTo(() => document.activeElement.textContent.trim() === "לשלוח");
    await p.keyboard.press("Enter");
    await card.page().getByText("נשמר, 3 הגיעו").first().waitFor();
    console.log("מקלדת בלבד: נשלח");
    await ctx.close();
  }
  await browser.close();
  for (const x of bad) console.log("  " + x);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log(String(e.message).split("\n").slice(0, 6).join("\n")); process.exit(1); });
