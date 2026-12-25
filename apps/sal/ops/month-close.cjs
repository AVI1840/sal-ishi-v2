// סגירת חודש מלאה על קובץ ההדגמה, בלי רשת: אימות מדגמי, מפגש מעוכב, אישור, הכרעה, תיקון בדיעבד וקובץ לכספים.
// הרצה: npm run build:sal-single ואז node apps/sal/ops/month-close.cjs
// SHOTS=תיקייה שומר צילום של כל שלב.
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const page = "file://" + path.resolve(__dirname, "../../../dist/sal-single/index.html");
const need = (ok, what) => { if (!ok) throw new Error(what); };
const sum = (s) => Number(s.replace(/[^\d-]/g, ""));

async function scenario(browser, size, viewport) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  await ctx.setOffline(true);
  const errors = [];
  const open = async (role) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    // ראשון בתחילת ינואר: דצמבר נסגר, והשבועיים האחרונים נמצאים ברובם בדצמבר
    await p.clock.setFixedTime(new Date("2027-01-03T10:00:00"));
    await p.goto(page);
    // תפקידים שאינם אחת משש הדלתות נמצאים תחת "עוד תפקידים"
    if (!(await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).isVisible())) await p.locator(".others summary").click();
    await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${role}$`) }) }).click();
    await p.waitForSelector(".ws nav button");
    return p;
  };
  let n = 0;
  const shot = async (p, name) => {
    await p.bringToFront();
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    need(wide <= 0, `גלילה לצד (${wide}px) ב-${name}`);
    if (!process.env.SHOTS) return;
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.screenshot({ path: path.join(process.env.SHOTS, `${size}-${String(++n).padStart(2, "0")}-${name}.png`) });
  };
  const dialog = (p) => p.getByRole("dialog");

  // 1. המלווה שואלת את האנשים. כאן כולם אומרים שלא היו, כדי שיהיה מה להכריע
  const comp = await open("מלווה");
  await comp.locator("[data-verify]").click();
  const rows = dialog(comp).locator("li");
  const total = await rows.count();
  need(total > 0, "אין הגעות לאימות");
  await shot(comp, "verify-list");
  await dialog(comp).getByRole("button", { name: /^(היה|הייתה) שם$/ }).first().click();
  await rows.nth(total - 1).waitFor({ state: "detached" });
  for (let left = total - 1; left > 0; left--) {
    await dialog(comp).getByRole("button", { name: /^לא (היה|הייתה)$/ }).first().click();
    await rows.nth(left - 1).waitFor({ state: "detached" });
  }
  // פעולה של מלווה מוחזקת 10 שניות כדי שאפשר יהיה לבטל
  await comp.waitForTimeout(11000);
  console.log(`${size}: ${total} הגעות לאימות, ${total - 1} אי התאמות`);

  // 2. בקרה כספית: מפעיל שאפשר לאשר ויש לו מפגש מעוכב, ומפעיל שכבר אושר
  const fin = await open("בקרה כספית");
  await fin.getByRole("region", { name: "תקציב מול ביצוע" }).waitFor();
  const table = fin.locator("main .card.xs").last();
  const names = await table.locator("tbody>tr:not(.sub)>td>button.lnk").filter({ hasNotText: /^[\d,]+$/ }).allInnerTexts();
  const line = (name) => table.locator("tbody>tr:not(.sub)", { has: fin.locator("button.lnk", { hasText: name }) }).first();
  const dueBtn = (name) => fin.getByRole("button", { name: `פירוק הסכום של ${name}` });
  let prov = "";
  for (const name of names) {
    const text = await line(name).innerText();
    if (/אושר|חסר דיווח|בקשת תיקון|ההסכם/.test(text)) continue;
    await line(name).locator("button.lnk").first().click();
    if (await fin.locator("tr.sub", { hasText: "מעוכבים" }).count()) { prov = name; break; }
    await line(name).locator("button.lnk").first().click();
  }
  need(prov, "אין מפעיל שאפשר לאשר עם מפגש מעוכב");
  const heldText = await fin.locator("tr.sub p", { hasText: "מעוכבים" }).innerText();
  const held = sum(heldText.split("₪")[0]);
  // כל התאריכים שמעכבים את המפעיל
  const dates = [...new Set([...heldText.matchAll(/(\d{1,2}\.\d{1,2})/g)].map((m) => m[1]))];
  need(held > 0, "מפגש מעוכב בלי סכום");
  await shot(fin, "held-session");
  const due = sum(await dueBtn(prov).innerText());
  await line(prov).getByRole("button", { name: "לאשר" }).click();
  await dialog(fin).getByRole("button", { name: /^לאשר [\d,]+ ₪/ }).click();
  await fin.locator(".said").getByText("אושר לתשלום").waitFor();

  // 3. קובץ לכספים: שורות החשבון מסתכמות למה שאושר, והמעוכב בנפרד
  const [file] = await Promise.all([fin.waitForEvent("download"), fin.getByRole("button", { name: "קובץ לכספים" }).click()]);
  const text = fs.readFileSync(await file.path(), "utf8").replace(/^﻿/, "");
  const cells = text.trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")));
  const col = (k) => cells[0].indexOf(k);
  const of = (kind) => cells.filter((c) => c[col("מפעיל")] === prov && c[col("סוג שורה")] === kind).reduce((a, c) => a + Number(c[col("סכום בשקלים")]), 0);
  need(of("חשבון") === due, `קובץ הכספים: ${of("חשבון")} ואושר ${due}`);
  need(of("מעוכב באימות") === held, `קובץ הכספים: מעוכב ${of("מעוכב באימות")} ועל המסך ${held}`);

  // 4. הרכזת מכריעה: ההגעה נכונה, והמפגש עובר לחשבון הבא
  const coord = await open("רכזת שכונה");
  const more = coord.getByRole("button", { name: /^עוד \d+$/ });
  const unfoldJobs = async () => { while (await more.count()) await more.first().click(); };
  const jobs = coord.locator("ul.jobs li", { hasText: "אי התאמה באימות" });
  await unfoldJobs();
  const before = await jobs.count();
  need(before === total - 1, `אצל הרכזת ${before} אי התאמות ולא ${total - 1}`);
  await shot(coord, "coordinator-disputes");
  // כל אי ההתאמות בתאריכים שמעכבים את המפעיל
  const settle = async (job, button, why) => {
    await job.getByRole("button", { name: "להכריע" }).click();
    await dialog(coord).locator("input[type=text]").fill(why);
    await dialog(coord).getByRole("button", { name: button }).click();
    await dialog(coord).waitFor({ state: "detached" });
    await unfoldJobs();
  };
  const blocking = jobs.filter({ hasText: new RegExp(`(^|\\D)(${dates.map((d) => d.replace(".", "\\.")).join("|")}):`) });
  await blocking.first().getByRole("button", { name: "להכריע" }).click();
  await shot(coord, "decide");
  await dialog(coord).getByRole("button", { name: "סגירה" }).click();
  let done = 0;
  while (await blocking.count()) {
    await settle(blocking.first(), "ההגעה נכונה", "נבדק מול דף הנוכחות");
    need(++done < 40, "אי ההתאמות לא נסגרות");
  }
  await fin.bringToFront();
  await fin.locator("button.chip", { hasText: "ינואר" }).click();
  if (!(await fin.locator("tr.sub").count())) await line(prov).locator("button.lnk").first().click();
  const extra = fin.locator("tr.sub tr", { hasText: "תיקון מדצמבר" });
  await extra.first().waitFor();
  const moved = (await extra.locator("td.num").allInnerTexts()).reduce((a, x) => a + sum(x), 0);
  need(moved === held, `לחשבון הבא עברו ${moved} ולא ${held}`);
  await shot(fin, "released-to-next-bill");

  // 5. תיקון בדיעבד: מסירים הגעה מחשבון שכבר אושר, והחשבון עצמו לא משתנה
  await fin.locator("button.chip", { hasText: "דצמבר" }).click();
  need(sum(await dueBtn(prov).innerText()) === due, "החשבון שאושר השתנה");
  let removed = 0;
  while (await jobs.count() && removed < 12) { await settle(jobs.first(), "להסיר את ההגעה", "המפעיל אישר שהסימון שגוי"); removed++; }
  need(sum(await dueBtn(prov).innerText()) === due, "החשבון שאושר השתנה אחרי תיקון");
  await fin.locator("button.chip", { hasText: "ינואר" }).click();
  const credits = await fin.locator("main").evaluate(() => document.querySelector("main [aria-label='תקציב מול ביצוע']").innerText);
  need(/תיקונים מחודשים קודמים/.test(credits), "אין שורת תיקונים מחודשים קודמים");
  await shot(fin, "next-month-summary");

  // 6. התשלום נסגר על ידי משתמש נוסף
  const treasury = await open("חשבות");
  const t = treasury.locator("main .card.xs").last().locator("tbody>tr:not(.sub)", { has: treasury.locator("button.lnk", { hasText: prov }) }).first();
  await t.locator("button.lnk").first().click();
  // התשלום חוזר פעם אחת: מאשרים שוב את אותו חשבון, ורק אז נרשמת אסמכתה
  await treasury.getByLabel("תשובת הכספים").fill("מספר חשבון שגוי");
  await treasury.getByRole("button", { name: "חזר", exact: true }).click();
  await treasury.locator(".said").getByText("נרשם שהתשלום חזר").waitFor();
  await fin.bringToFront();
  await fin.locator("button.chip", { hasText: "דצמבר" }).click();
  await line(prov).getByRole("button", { name: "לאשר שוב" }).click();
  await dialog(fin).getByRole("button", { name: /^לאשר [\d,]+ ₪/ }).click();
  await fin.locator(".said").getByText("אושר לתשלום").waitFor();
  need(sum(await dueBtn(prov).innerText()) === due, "החשבון השתנה אחרי שהתשלום חזר");
  await treasury.bringToFront();
  await treasury.getByLabel("תשובת הכספים").fill("A-2001");
  await treasury.getByRole("button", { name: "שולם", exact: true }).click();
  await treasury.locator(".said").getByText("נרשם שהתשלום בוצע").waitFor();
  await shot(treasury, "paid");

  need(!errors.length, errors.join("\n"));
  await ctx.close();
  console.log(`${size}: ${prov}, אושרו ${due}, עוכבו ${held} ועברו לחשבון הבא, ${removed} הגעות הוסרו בדיעבד, תשלום חזר ונשלח שוב. עבר`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    await scenario(browser, "desktop", { width: 1280, height: 850 });
    await scenario(browser, "phone", { width: 390, height: 844 });
  } finally { await browser.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
