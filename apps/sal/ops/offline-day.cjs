// יום עבודה של מלווה ומפעיל כשאין שרת: טעינה מחדש, סגירת לשונית, ביטול, תשובה שאבדה בדרך, וסנכרון.
// עובר רק אם שום פעולה לא אבדה ושום פעולה לא נרשמה פעמיים.
// דורש: npm run build:field-server, ו-TEST_DATABASE_URL של מסד בדיקות (הסכמות נמחקות).
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const pg = require("pg");

const root = path.resolve(__dirname, "../../..");
const PORT = 8138;
const base = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const must = (x, what) => { if (!x) throw new Error(`נכשל: ${what}`); };
const step = (x) => console.log(`✓ ${x}`);

let srv = null;
async function up() {
  srv = spawn("node", ["dist/server/server.mjs"], { cwd: root, env: { ...process.env, MODE: "demo", DEV_LOGIN: "1", PORT: String(PORT), DATABASE_URL: process.env.TEST_DATABASE_URL, SESSION_KEY: "offline-check", RESEARCH_KEY: "offline-check" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok, no) => { srv.stdout.on("data", (d) => String(d).includes('"up"') && ok()); srv.on("exit", (c) => no(new Error(`השרת נפל: ${c}`))); });
}
const down = () => new Promise((ok) => { srv.removeAllListeners("exit"); srv.on("exit", ok); srv.kill("SIGKILL"); });

async function main() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("חסר TEST_DATABASE_URL");
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query("drop schema public cascade; create schema public");
  await up();
  const b = await chromium.launch();
  const errors = [];
  try {
    const open = async (user) => {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      const p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(base);
      await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${user}$`) }) }).click();
      await p.waitForSelector(".ws nav button");
      await p.evaluate(() => navigator.serviceWorker.ready);
      return { ctx, p };
    };
    const queued = (p, uid) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]"), `sal-left:${uid}`);
    const status = (p) => p.locator(".top .demo").innerText();
    const co = await open("רונית");
    const st = await open("סטודיו תנועה");
    const world = await co.p.evaluate(() => fetch("/api/world").then((r) => r.json()).then((x) => x.world));
    const who = world.people.find((x) => x.goals.length && x.phone && x.hospital === undefined);
    must(who, `אין אדם מתאים. ${world.people.length} אנשים, לדוגמה ${JSON.stringify(world.people[0]).slice(0, 400)}`);
    const name = `${who.first} ${who.last}`;
    await down();
    step("שני משתמשים נכנסו, והשרת כובה");

    // המלווה: טעינה מחדש, חיפוש, חיוג
    let p = co.p;
    await p.reload();
    await p.waitForSelector(".ws nav button");
    must((await status(p)).includes("אין רשת"), "שורת המצב לא אומרת שאין רשת");
    await p.getByRole("button", { name: "חיפוש אדם" }).click();
    await p.getByRole("dialog").getByRole("searchbox").fill(name);
    await p.getByRole("dialog").getByRole("button", { name: "לתיק" }).first().click();
    await p.getByRole("heading", { name, level: 1 }).waitFor();
    must((await p.locator('.case a[href^="tel:"]').count()) > 0, "אין לחצן חיוג בתיק");
    step("בלי רשת: התיק נפתח בחיפוש, עם חיוג");

    const noAnswer = p.locator(".case").getByRole("button", { name: /^לא ענ/ }).first();
    const before = (await queued(p, "ronit")).length;
    await noAnswer.click();
    await p.getByRole("button", { name: "לבטל", exact: true }).click();
    await sleep(500);
    must((await queued(p, "ronit")).length === before, "פעולה שבוטלה נרשמה");
    step("ביטול בתוך 10 שניות: דבר לא נרשם");

    await p.goto(`${base}/#companion-people_${who.id}`);
    await p.locator(".case").getByRole("button", { name: /^לא ענ/ }).first().click();
    await p.goto(`${base}/#companion-people_${who.id}`);
    await p.locator("details.more > summary").click();
    await p.locator("details", { hasText: "פרטים ואיש קשר" }).last().locator("> summary").click();
    await p.locator("details", { hasText: "פרטים ואיש קשר" }).last().getByLabel("טלפון", { exact: true }).fill("050-555-0177");
    await p.locator("details", { hasText: "פרטים ואיש קשר" }).last().getByRole("button", { name: "לשמור" }).click();
    // סוגרים את הלשונית לפני שעברו 10 השניות
    await p.close();
    p = await co.ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${base}/#companion-people_${who.id}`);
    await p.getByRole("heading", { name, level: 1 }).waitFor();
    const mine = await queued(p, "ronit");
    must(mine.filter((x) => x.a.t === "noanswer").length === 1 && mine.filter((x) => x.a.t === "edit").length === 1, `אחרי סגירת הלשונית: ${mine.map((x) => x.a.t)}`);
    must((await p.locator('.case a[href^="tel:"]').first().getAttribute("href")).includes("0505550177"), "הטלפון החדש לא מוצג");
    step(`לשונית נסגרה ונפתחה: ${mine.length} פעולות שמורות, והטלפון החדש מוצג`);

    // המפעיל: דיווח נוכחות בלי רשת
    const q = st.p;
    await q.reload();
    await q.waitForSelector(".ws nav button");
    const form = q.locator(".att").first();
    if (!(await form.isVisible())) await q.locator("details.fold summary").first().click();
    if (!(await form.isVisible())) await q.locator("details.fold").getByRole("button", { name: /^(לדווח|לבקש לדווח)$/ }).first().click();
    const att = q.locator(".att:visible").first();
    const names = att.locator(".names button:not([disabled])");
    const came = Math.min(2, await names.count());
    for (let i = 0; i < came; i++) await names.nth(i).click();
    await att.locator('input[type="number"]').fill(String(came));
    await att.locator(".send .btn.main").click();
    await sleep(500);
    await q.reload();
    await q.waitForSelector(".ws nav button");
    const theirs = await queued(q, "studio");
    must(theirs.length === 1 && ["report", "fixask"].includes(theirs[0].a.t), `תור המפעיל: ${theirs.map((x) => x.a.t)}`);
    must((await status(q)).includes("אין רשת"), "שורת המצב של המפעיל");
    step(`המפעיל דיווח בלי רשת (${came} הגיעו), והדיווח שרד טעינה מחדש`);

    // הרשת חוזרת. התשובה הראשונה אובדת בדרך
    let lost = 0;
    await co.ctx.route("**/api/actions", async (route) => {
      if (lost++) return route.continue();
      await route.fetch();
      await route.abort();
    });
    const sent = [...(await queued(p, "ronit")), ...theirs];
    await up();
    for (const [page, uid] of [[p, "ronit"], [q, "studio"]]) {
      await page.waitForFunction((k) => !localStorage.getItem(k), `sal-left:${uid}`, { timeout: 40000 });
      must(!(await page.evaluate((k) => localStorage.getItem(k), `sal-lost:${uid}`)), `פעולות נדחו אצל ${uid}: ${await page.evaluate((k) => localStorage.getItem(k), `sal-lost:${uid}`)}`);
    }
    must(lost > 1, "התשובה לא אבדה, ולכן הכפילות לא נבדקה");
    const rows = (await db.query("select id::text, actor from events where actor in ('ronit','studio') order by seq")).rows;
    const ids = rows.map((r) => r.id);
    must(sent.every((x) => ids.filter((i) => i === x.id).length === 1), `לא כל פעולה נרשמה פעם אחת: ${sent.length} נשלחו, ${ids.length} נרשמו`);
    step(`הרשת חזרה: ${sent.length} פעולות נרשמו, כל אחת פעם אחת`);
    await p.waitForFunction(() => !document.querySelector(".top .demo").textContent.includes("אין רשת"));
    const after = await p.evaluate(() => fetch("/api/world").then((r) => r.json()).then((x) => x.world));
    const now = after.people.find((x) => x.id === who.id);
    must(now.phone.replace(/\D/g, "") === "0505550177" && now.tries === who.tries + 1, `בשרת: ${now.phone}, ניסיונות ${now.tries}`);
    step("בשרת: הטלפון החדש וניסיון החיוג");
    if (errors.length) throw new Error(`שגיאות בדף: ${errors.join("; ")}`);
    console.log("עבר: יום עבודה בלי רשת");
  } finally {
    await b.close();
    srv?.kill("SIGKILL");
    await db.end();
  }
}
main().catch((e) => { console.log(e.message.split("\n").slice(0, 12).join("\n")); process.exit(1); });
