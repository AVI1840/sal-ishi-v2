// תרחיש מקצה לקצה על קובץ ההדגמה עצמו, בלי רשת: חשבון נחסם, מושלם, מאושר, משולם, מתוקן ונבדק עד המפגש הבודד.
// לכל תפקיד חלון משלו, על אותם נתונים. רץ בשלושה תאריכים, ובשני רוחבי מסך.
// הרצה: npm run build:sal-single ואז node apps/sal/ops/monday.cjs
// SHOTS=תיקייה שומר צילום של כל שלב.
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const page = "file://" + path.resolve(__dirname, "../../../dist/sal-single/index.html");
const DATES = ["2026-12-28", "2026-12-27", "2026-12-29"];
const SIZES = { desktop: { width: 1280, height: 850 }, phone: { width: 390, height: 844 } };
const PROV = "סטודיו תנועה";
const need = (ok, what) => { if (!ok) throw new Error(what); };

async function scenario(browser, date, size) {
  const ctx = await browser.newContext({ viewport: SIZES[size], acceptDownloads: true });
  await ctx.setOffline(true);
  const errors = [];
  ctx.on("request", (r) => { if (/^https?:/.test(r.url())) errors.push("פנייה לרשת: " + r.url()); });
  const open = async (role) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await p.clock.setFixedTime(new Date(date + "T10:00:00"));
    await p.goto(page);
    // תפקידים שאינם אחת משש הדלתות נמצאים תחת "עוד תפקידים"
    if (!(await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).isVisible())) await p.locator(".others summary").click();
    await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).click();
    await p.waitForSelector(".ws nav button");
    return p;
  };
  let n = 0;
  const shot = async (p, name) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    need(wide <= 0, `גלילה לצד (${wide}px) ב-${name}`);
    const bad = await p.evaluate(() => {
      // טבלה לא נחתכת, ובחלון קופץ שום דבר לא מציץ מתחת לסרגל השליחה
      const cut = [...document.querySelectorAll(".card.xs")].filter((x) => x.scrollWidth - x.clientWidth > 1).map((x) => `${x.scrollWidth - x.clientWidth}px: ` + [...x.querySelectorAll("td,th")].filter((c) => c.getBoundingClientRect().left < x.getBoundingClientRect().left - 1).map((c) => c.textContent).slice(0, 3).join(" / ")).join();
      const under = [...document.querySelectorAll(".sheet .att .send")].filter((x) => x.closest(".body").getBoundingClientRect().bottom - x.getBoundingClientRect().bottom > 1).length;
      return cut ? `טבלה נחתכת ${cut}` : under ? "תוכן מציץ מתחת לשליחה" : "";
    });
    need(!bad, `${bad} ב-${name}`);
    if (!process.env.SHOTS || date !== DATES[0]) return;
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.screenshot({ path: path.join(process.env.SHOTS, `${size}-${String(++n).padStart(2, "0")}-${name}.png`) });
  };
  // בטלפון חלק מהעמודים נמצאים תחת "עוד"
  const nav = async (p, name) => {
    const b = p.locator(".ws>nav>button", { hasText: name }).first();
    if (await b.isVisible()) return b.click();
    await p.locator(".ws>nav>button", { hasText: "עוד" }).click();
    await p.locator(".ws").getByRole("button", { name }).filter({ visible: true }).last().click();
  };
  // שורה שנפתחה נשארת פתוחה גם אחרי מעבר בין חודשים
  const unfold = async (p) => { const b = row(p).locator("button.lnk", { hasText: PROV }); if ((await b.getAttribute("aria-expanded")) !== "true") await b.click(); };
  const chip = (p, name) => p.locator("button.chip", { hasText: name }).click();
  const row = (p) => p.locator("table.tb tbody tr", { has: p.locator("button.lnk", { hasText: PROV }) }).first();
  const due = async (p) => (await p.getByRole("button", { name: `פירוק הסכום של ${PROV}` }).innerText()).trim();
  const said = (p, text) => p.locator(".said").getByText(text).waitFor();
  const dialog = (p) => p.getByRole("dialog");
  const names = (scope, checked) => scope.locator(`.names button:not([disabled])[aria-checked="${checked}"]`);

  // 1. בקרה כספית: האישור נחסם, עם הסיבה
  const fin = await open("בקרה כספית");
  await row(fin).getByRole("button", { name: "לאשר" }).click();
  await fin.getByText("אי אפשר לאשר: חסר דיווח על מפגש אחד").waitFor();
  await shot(fin, "approval-blocked");

  // 2. המפעיל מבקש לדווח באיחור, עם סיבה
  const studio = await open("מפעיל שירות");
  await nav(studio, "תשלום");
  await chip(studio, "נובמבר");
  await studio.getByRole("button", { name: "לבקש לדווח" }).click();
  const ask = dialog(studio);
  await ask.locator("input[type=number]").fill("3");
  for (let i = 0; i < 3; i++) await names(ask, false).first().click();
  await ask.locator("input[type=text]").fill("דף הנוכחות נמצא באיחור");
  await shot(studio, "late-report");
  await ask.getByRole("button", { name: "לשלוח לרכזת" }).click();
  await said(studio, "הבקשה נשלחה לרכזת");

  //    הרכזת מאשרת
  const coord = await open("רכזת שכונה");
  await coord.getByRole("button", { name: "לאשר או לדחות" }).click();
  await shot(coord, "coordinator-approves");
  await dialog(coord).getByRole("button", { name: "לאשר את התיקון" }).click();
  await said(coord, "התיקון אושר");

  // 3. הסכום התעדכן, והאישור עובר. מי שאישר לא רושם את ההעברה
  await row(fin).getByText("חסר דיווח").waitFor({ state: "detached" });
  const approved = await due(fin);
  await row(fin).getByRole("button", { name: "לאשר" }).click();
  await shot(fin, "approve-confirm");
  await dialog(fin).getByRole("button", { name: /^לאשר [\d,]+ ₪/ }).click();
  await said(fin, "אושר לתשלום");
  await unfold(fin);
  await fin.getByText("אושר על ידך").waitFor();
  need(!(await fin.getByLabel("תשובת הכספים").count()), "מי שאישר יכול לרשום אסמכתה");
  await shot(fin, "approver-cannot-pay");
  const treasury = await open("חשבות");
  await unfold(treasury);
  await treasury.getByLabel("תשובת הכספים").fill("A-1207");
  await treasury.getByRole("button", { name: "שולם", exact: true }).click();
  await said(treasury, "נרשם שהתשלום בוצע");
  await shot(treasury, "paid-by-second-user");

  // 4. תיקון בחודש שאושר: החודש לא משתנה, והזיכוי בחשבון הבא
  await nav(coord, "תשלומים");
  await coord.getByRole("button", { name: `פירוק הסכום של ${PROV}` }).click();
  const d = dialog(coord);
  await d.locator(".sessions button.lnk").first().click();
  const group = await d.locator("h2").first().innerText();
  const session = d.locator(".sessions li", { hasText: /הגעות/ }).filter({ has: coord.locator("button.lnk") }).first();
  const when = (await session.locator("button.lnk").innerText()).trim();
  await session.locator("button.lnk").click();
  await d.getByRole("button", { name: "לתקן" }).click();
  await names(d, true).first().click();
  await d.getByRole("button", { name: "פחות אחד" }).click();
  await d.locator("input[type=text]").fill("סומן בטעות");
  await shot(coord, "fix-after-approval");
  await d.getByRole("button", { name: "לשמור תיקון" }).click();
  await said(coord, "נשמר");
  await fin.waitForTimeout(1500);
  need((await due(fin)) === approved, `החשבון שאושר השתנה: ${approved} נהיה ${await due(fin)}`);
  await chip(fin, "דצמבר");
  await unfold(fin);
  const credit = fin.locator("tr.sub tr", { hasText: "תיקון מנובמבר" }).first();
  await credit.waitFor();
  need((await credit.innerText()).includes("-"), "אין זיכוי שלילי בחשבון הבא");
  await shot(fin, "credit-next-month");

  // 5. מהסכום עד המפגש, המדווח והתיקון
  await chip(fin, "נובמבר");
  await fin.getByRole("button", { name: `פירוק הסכום של ${PROV}` }).click();
  const x = dialog(fin);
  await x.locator(".sessions button.lnk", { hasText: group.split(",")[0] }).first().click();
  await shot(fin, "drill-group");
  await x.locator(".sessions button.lnk", { hasText: when }).first().click();
  await x.getByText("תוקן אחרי שהחשבון אושר").waitFor();
  const text = await x.innerText();
  need(text.includes("רכזת פסגת זאב") && text.includes("סומן בטעות"), "חסר בפירוק: מי תיקן ולמה");
  await shot(fin, "drill-session");

  // 6. בחדר 12, סומנו 13: לא נשלח
  await nav(studio, "מפגשים היום");
  // טופס הנוכחות נפתח בלחיצה
  const report = studio.getByRole("button", { name: "לדווח מי הגיע" });
  if (await report.count()) await report.click();
  let box = studio.locator(".att:visible").first();
  if (!(await box.count())) {
    await studio.locator("details.fold").getByRole("button", { name: /^(לדווח|לבקש תיקון|לבקש לדווח)$/ }).first().click();
    box = dialog(studio).locator(".att");
  }
  await box.locator("input[type=number]").fill("12");
  while ((await names(box, true).count()) < 13) await names(box, false).first().click();
  const send = box.locator(".send .btn");
  need(await send.isDisabled(), "אפשר לשלוח 13 כשבחדר 12");
  need((await box.locator(".send p").innerText()).includes("בחדר 12, סומנו 13"), "אין הסבר למה לא נשלח");
  await send.scrollIntoViewIfNeeded();
  await shot(studio, "more-than-in-room");

  await ctx.close();
  need(!errors.length, errors.join(" | "));
}

(async () => {
  const browser = await chromium.launch();
  let bad = 0;
  for (const size of Object.keys(SIZES))
    for (const date of DATES) {
      const t = Date.now();
      try {
        await scenario(browser, date, size);
        console.log(`עבר ${date} ${size}, ${((Date.now() - t) / 1000).toFixed(0)} שניות`);
      } catch (e) {
        bad++;
        console.log(`נכשל ${date} ${size}: ${String(e.message).split("\n").slice(0, 4).join(" ")}`);
      }
    }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
