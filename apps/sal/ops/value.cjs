// הערך של כל דלת כניסה, במחשב ובטלפון:
// כותרת אחת, פעולה ראשית גלויה בלי גלילה, בלי גלילה לרוחב ובלי ליקויי נגישות, גם באותיות גדולות,
// ואחר כך המשימה עצמה של כל תפקיד, מקצה לקצה.
// הרצה: npm run build:sal-single (ואם יש TEST_DATABASE_URL גם build:field-server) ואז node apps/sal/ops/value.cjs
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "../../..");
const page = "file://" + path.join(root, "dist/sal-single/index.html");
const AXE = require.resolve("axe-core/axe.min.js", { paths: [root] });
const SIZES = { desktop: { width: 1280, height: 850 }, phone: { width: 390, height: 844 } };
/** אותיות גדולות: כמו הגדלה בדפדפן, אותו מסך עם פחות נקודות */
const BIG = { desktop: { width: 1024, height: 680 }, phone: { width: 320, height: 690 } };
const DOORS = ["אזרח", "מלווה", "מפעיל שירות", "ניהול ספקים", "מדינה", "מאחורי הקלעים"];
const DATE = "2026-12-28T10:00:00";
/** הפעולה הראשית בכל מסך */
const MAIN = { "כניסה": ".enter button", "אזרח": ".cz .jump, .item .btn.main, .search input", "מלווה": ".case .btn.main, .q .qi", "מפעיל שירות": ".btn.main", "ניהול ספקים": ".todo-row .btn", "מדינה": ".btn.main", "מאחורי הקלעים": ".btn.main" };
const bad = [];
const must = (x, what) => { if (!x) throw new Error(what); };

async function main() {
  const browser = await chromium.launch();
  const fresh = async (viewport) => {
    const ctx = await browser.newContext({ viewport });
    await ctx.setOffline(true);
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => bad.push(e.message));
    await p.clock.setFixedTime(new Date(DATE));
    await p.goto(page);
    await p.locator(".enter button").first().waitFor();
    return p;
  };
  const role = (p, name) => p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${name}$`) }) });
  const enter = async (p, name) => {
    if (!(await role(p, name).isVisible())) await p.locator(".others summary").click();
    await role(p, name).click();
    await p.waitForSelector(".ws nav button, .cz nav button");
    await p.waitForTimeout(300);
  };
  const look = async (p, door, where) => {
    await p.waitForTimeout(350);
    const r = await p.evaluate((sel) => {
      const seen = (e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
      // גלויה: כולה בתוך המסך, ושום דבר לא מכסה את מרכזה
      const inView = (e) => { const q = e.getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight + 1 || q.left < 0 || q.right > innerWidth + 1) return false; return e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); };
      return {
        h1: [...document.querySelectorAll("h1")].filter(seen).length,
        main: [...document.querySelectorAll(sel)].filter(seen).filter((e) => !e.disabled).some(inView),
        wide: Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll(".ws>.body, .ws main, .cz .scroll, #main")].map((e) => e.scrollWidth - e.clientWidth)),
      };
    }, MAIN[door]);
    if (r.h1 !== 1) bad.push(`${where}: ${r.h1} כותרות ראשיות`);
    if (!r.main) bad.push(`${where}: אין פעולה ראשית גלויה בלי גלילה`);
    if (r.wide > 1) bad.push(`${where}: גלילה לרוחב ${r.wide}`);
    if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE });
    const a = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }));
    for (const v of a.violations) bad.push(`${where}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`);
  };
  const task = async (name, f) => {
    try {
      await f();
      console.log(`✓ ${name}`);
    } catch (e) {
      bad.push(`${name}: ${String(e.message).split("\n").slice(0, 3).join(" ")}`);
    }
  };

  try {
    for (const size of Object.keys(SIZES)) {
      // המסך הראשון של כל דלת, רגיל ובאותיות גדולות
      for (const [how, viewport] of [["", SIZES[size]], [", אותיות גדולות", BIG[size]]]) {
        const e = await fresh(viewport);
        await look(e, "כניסה", `${size}${how}: כניסה`);
        must((await e.locator(".doors6 b").allInnerTexts()).join() === DOORS.join(), "שש דלתות, לפי הסדר");
        await e.context().close();
        for (const door of DOORS) {
          const p = await fresh(viewport);
          await enter(p, door);
          // לאזרח יש גם הגדרה של אותיות גדולות בתוך המסך
          if (how && door === "אזרח") {
            await p.locator(".cz nav button", { hasText: "אני" }).click();
            await p.getByRole("radio", { name: "גדול מאוד" }).click();
            await p.locator(".cz nav button", { hasText: "ראשי" }).click();
          }
          await look(p, door, `${size}${how}: ${door}`);
          await p.context().close();
        }
      }

      // אזרח: מצטרף בשלוש לחיצות, כולל הכניסה
      await task(`${size}: אזרח מצטרף בשלוש לחיצות`, async () => {
        const p = await fresh(SIZES[size]);
        await enter(p, "אזרח");
        await p.locator(".cz .item .btn.main", { hasText: "להצטרף" }).first().click();
        await p.getByRole("dialog").locator(".btn.ok, .btn.main").click();
        await p.locator(".done").waitFor();
        await p.context().close();
      });
      await task(`${size}: אזרח מצטרף במקלדת בלבד`, async () => {
        const p = await fresh(SIZES[size]);
        const tabTo = async (fits) => {
          for (let i = 0; i < 300; i++) {
            if (await p.evaluate(fits)) return;
            await p.keyboard.press("Tab");
          }
          throw new Error("לא הגיעו בעזרת Tab");
        };
        await tabTo(() => document.activeElement.matches(".enter button") && document.activeElement.querySelector("b").textContent === "אזרח");
        await p.keyboard.press("Enter");
        await p.waitForSelector(".cz .item");
        await tabTo(() => document.activeElement.matches(".item .btn.main") && document.activeElement.textContent === "להצטרף");
        await p.keyboard.press("Enter");
        await p.getByRole("dialog").waitFor();
        await tabTo(() => document.activeElement.matches(".sheet .btn.ok, .sheet .btn.main"));
        await p.keyboard.press("Enter");
        await p.locator(".done").waitFor();
        await p.context().close();
      });

      // מלווה: שמונה שיחות ברצף, מאחת ישר לבאה
      await task(`${size}: מלווה מסיימת שמונה שיחות ברצף`, async () => {
        const p = await fresh(SIZES[size]);
        await enter(p, "מלווה");
        if (!(await p.locator(".case h1, .case h2.pn").count())) await p.locator(".q .qi").first().click();
        const done = new Set();
        for (let i = 1; i <= 8; i++) {
          const c = p.locator(".case");
          await c.locator(".who-card").waitFor();
          const who = await c.locator(".pn").first().innerText();
          must(!done.has(who), `שיחה ${i} חזרה ל-${who}`);
          done.add(who);
          const talk = c.getByRole("button", { name: /לתעד שיחה$/ });
          if (await talk.count()) {
            await talk.click();
            await c.locator("textarea").fill("שוחחנו, הכול בסדר");
            await c.getByRole("button", { name: /^(לשמור את השיחה|אישר בשיחה|אישרה בשיחה)$/ }).click();
          } else {
            // מי שאין אצלו שיחה לתעד, למשל לפני שיחת היכרות: נרשם שלא ענה
            await c.getByRole("button", { name: /^(לא ענה|לא ענתה)$/ }).click();
          }
          await p.waitForTimeout(300);
          // בטלפון ובתיק שנפתח מהרשימה יש כפתור לפנייה הבאה. במסך הרחב היא עולה לבד
          const next = c.getByRole("button", { name: /^לפנייה הבאה/ });
          if (i < 8 && (await next.count())) await next.click();
        }
        if (await p.locator(".case .x").isVisible()) await p.locator(".case .x").click();
        const h = await p.locator("h1:visible").first().innerText();
        must(!/ 8 שיחות/.test(h), `הכותרת לא התקדמה: ${h}`);
        await p.context().close();
      });

      // מפעיל: משלים דיווח חסר, הרכזת מאשרת, והחשבון משתחרר
      await task(`${size}: מפעיל משלים דיווח והחשבון משתחרר`, async () => {
        const p = await fresh(SIZES[size]);
        await enter(p, "מפעיל שירות");
        const month = async () => {
          await p.locator(".ws>nav>button", { hasText: "תשלום" }).first().click();
          await p.locator("button.chip", { hasText: "נובמבר" }).click();
        };
        await month();
        await p.getByRole("button", { name: "לבקש לדווח" }).click();
        const d = p.getByRole("dialog");
        await d.locator("input[type=number]").fill("3");
        for (let i = 0; i < 3; i++) await d.locator('.names button:not([disabled])[aria-checked="false"]').first().click();
        await d.locator("input[type=text]").fill("דף הנוכחות נמצא באיחור");
        await d.getByRole("button", { name: "לשלוח לרכזת" }).click();
        await d.waitFor({ state: "detached" });
        const c = await p.context().newPage();
        c.setDefaultTimeout(20000);
        await c.clock.setFixedTime(new Date(DATE));
        await c.goto(page);
        await enter(c, "רכזת שכונה");
        await c.getByRole("button", { name: "לאשר או לדחות" }).click();
        await c.getByRole("dialog").getByRole("button", { name: "לאשר את התיקון" }).click();
        await c.getByRole("dialog").waitFor({ state: "detached" });
        await p.locator(".blocked").waitFor({ state: "detached" });
        must((await p.getByRole("button", { name: "לבקש לדווח" }).count()) === 0, "נשאר מפגש בלי דיווח");
        await p.context().close();
      });

      // ניהול ספקים: מהכניסה לפעולה בשתי לחיצות
      await task(`${size}: ניהול ספקים מגיע לפעולה בשתי לחיצות`, async () => {
        const p = await fresh(SIZES[size]);
        await enter(p, "ניהול ספקים");
        await p.locator("#sup-detail .todo-row .btn").first().click();
        await p.locator("#sup-detail .todo-row", { hasText: "נרשם ב-" }).first().waitFor();
        await p.context().close();
      });

      // מדינה: ממטרה להחלטה
      await task(`${size}: מדינה עוברת ממטרה להחלטה`, async () => {
        const p = await fresh(SIZES[size]);
        await enter(p, "מדינה");
        await p.locator(".goal").nth(1).click();
        await p.locator(".goal").first().click();
        await p.locator("#decide .act .btn.main").first().click();
        await p.locator("#decide [role=status]", { hasText: "אושר" }).waitFor();
        await p.context().close();
      });
    }
    if (process.env.TEST_DATABASE_URL) await task("בתשובת השרת למדינה אין שם של אדם", () => server(browser));
    else console.log("בלי TEST_DATABASE_URL: תשובת השרת לא נבדקה");
  } finally { await browser.close(); }
  if (bad.length) { console.log(bad.join("\n")); console.log(`${bad.length} ליקויים`); process.exit(1); }
  console.log("עבר: הערך של כל דלת");
}

/** שרת הדגמה: מה שהמדינה מקבלת, מול השמות שהמלווה רואה */
async function server(browser) {
  const PORT = 8143;
  const base = `http://localhost:${PORT}`;
  const pg = require("pg");
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query("drop schema public cascade; create schema public");
  await db.end();
  const srv = spawn("node", ["dist/server/server.mjs"], { cwd: root, env: { ...process.env, MODE: "demo", DEV_LOGIN: "1", PORT: String(PORT), DATABASE_URL: process.env.TEST_DATABASE_URL, SESSION_KEY: "value-check", RESEARCH_KEY: "value-check" }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    let out = "";
    await new Promise((ok, no) => { srv.stdout.on("data", (d) => { out += d; if (out.includes('"up"')) ok(); }); srv.on("exit", (c) => no(new Error(`השרת נפל: ${c}`))); });
    const answer = async (user) => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      p.setDefaultTimeout(30000);
      await p.goto(base);
      await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${user}$`) }) }).click();
      await p.waitForSelector(".ws nav button");
      const x = await p.evaluate(() => fetch("/api/world").then((r) => r.text()));
      await ctx.close();
      return x;
    };
    const people = JSON.parse(await answer("רונית")).world.people;
    must(people.length > 10, "אין אנשים בעולם של המלווה");
    const state = await answer("מטה התוכנית");
    const leaked = people.filter((p) => state.includes(`"${p.id}"`) || state.includes(`${p.first} ${p.last}`));
    must(!leaked.length, `שמות בתשובה למדינה: ${leaked.length}`);
    must(JSON.parse(state).world.people.length === 0, "המדינה קיבלה אנשים");
  } finally { srv.kill(); }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
