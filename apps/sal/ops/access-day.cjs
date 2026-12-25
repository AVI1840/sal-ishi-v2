// גישה דרך המסכים מול שרת: 200 משתמשים מקובץ אחד, וכניסה של אזרח בקישור אישי ובקוד.
// בלי ספק הודעות, שרת ההדגמה כותב את הקוד ליומן שלו, ומשם הוא נקרא כאן.
// דורש: npm run build:field-server, ו-TEST_DATABASE_URL של מסד בדיקות (הסכמות נמחקות).
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const pg = require("pg");

const root = path.resolve(__dirname, "../../..");
const PORT = 8139;
const base = `http://localhost:${PORT}`;
const must = (x, what) => { if (!x) throw new Error(`נכשל: ${what}`); };
const step = (x) => console.log(`✓ ${x}`);
const N = 200;

let out = "";
async function up() {
  const env = { ...process.env, MODE: "demo", DEV_LOGIN: "1", PORT: String(PORT), DATABASE_URL: process.env.TEST_DATABASE_URL, SESSION_KEY: "access-check", RESEARCH_KEY: "access-check" };
  delete env.MESSAGES_URL;
  const srv = spawn("node", ["dist/server/server.mjs"], { cwd: root, env, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok, no) => { srv.stdout.on("data", (d) => { out += d; if (out.includes('"up"')) ok(); }); srv.on("exit", (c) => no(new Error(`השרת נפל: ${c}`))); });
  return srv;
}

async function main() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("חסר TEST_DATABASE_URL");
  const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query("drop schema public cascade; create schema public");
  const srv = await up();
  const b = await chromium.launch();
  const errors = [];
  let shots = 0;
  const shot = async (p, name) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    must(wide <= 0, `גלילה לצד ב-${name}`);
    if (!process.env.SHOTS) return;
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.screenshot({ path: path.join(process.env.SHOTS, `${String(++shots).padStart(2, "0")}-${name}.png`) });
  };
  try {
    const page = async (viewport = { width: 390, height: 844 }) => {
      const ctx = await b.newContext({ viewport });
      const p = await ctx.newPage();
      p.setDefaultTimeout(20000);
      p.on("pageerror", (e) => errors.push(e.message));
      return p;
    };
    const login = async (p, user) => {
      await p.goto(base);
      await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${user}$`) }) }).click();
      await p.waitForSelector(".ws nav button, .cz");
    };

    // 1. מנהל המשתמשים פותח 200 מקובץ אחד
    const boss = await page({ width: 1280, height: 850 });
    await login(boss, "ניהול ותפעול");
    const world = await boss.evaluate(() => fetch("/api/world").then((r) => r.json()).then((x) => x.world));
    const rows = ["מזהה,שם,תפקיד,מלווה,מפעיל,שכונות,הרשאות"];
    for (let i = 0; i < N; i++) rows.push(i % 2 ? `worker${i}@example.org,עובד ${i},מלווה,${world.comps[i % world.comps.length].name},,,` : `worker${i}@example.org,עובד ${i},מפעיל,,${world.ops.prov[i % world.ops.prov.length].name},,`);
    rows.push("broken@example.org,בלי תפקיד,קוסם,,,,");
    const file = path.join(os.tmpdir(), "sal-users.csv");
    fs.writeFileSync(file, "﻿" + rows.join("\n"));
    await boss.goto(`${base}/#manage-users`);
    await boss.getByRole("button", { name: "לפתוח מקובץ" }).click();
    const d = boss.getByRole("dialog");
    await d.locator("input[type=file]").setInputFiles(file);
    await d.getByText(`${N} חדשים`).waitFor();
    await d.getByText("תפקיד לא מוכר").waitFor();
    await shot(boss, "users-preview");
    const t0 = Date.now();
    await d.getByRole("button", { name: `לפתוח ${N} משתמשים` }).click();
    await boss.getByText(`נפתחו ${N} משתמשים`).waitFor();
    const n = Number((await db.query("select count(*) n from public.users where id like 'worker%'")).rows[0].n);
    must(n === N, `במסד ${n} משתמשים`);
    step(`${N} משתמשים נפתחו מקובץ אחד, ב-${((Date.now() - t0) / 1000).toFixed(1)} שניות. השורה הפסולה לא נפתחה`);
    await shot(boss, "users-opened");

    // 2. המלווה נותנת קישור אישי
    const comp = await page();
    await login(comp, "רונית");
    const mine = await comp.evaluate(() => fetch("/api/world").then((r) => r.json()).then((x) => x.world.people.find((p) => p.phone && p.goals.length && p.hospital === undefined)));
    await comp.goto(`${base}/#companion-people_${mine.id}`);
    await comp.locator(".case").getByRole("button", { name: "קישור אישי" }).click();
    const s = comp.getByRole("dialog");
    await s.getByRole("button", { name: "ליצור קישור" }).click();
    const url = await s.locator("input[readonly]").inputValue();
    must(url.startsWith(`${base}/?p=`), `קישור לא צפוי: ${url}`);
    await shot(comp, "link-issued");
    step("המלווה יצרה קישור אישי מהתיק");

    // 3. האזרח: קוד לטלפון, קוד שגוי, קוד נכון
    const cit = await page();
    await cit.goto(url);
    await cit.getByRole("button", { name: "לשלוח לי קוד" }).click();
    await cit.getByText("שלחנו קוד לטלפון").waitFor();
    await shot(cit, "code-sent");
    const sms = () => out.split("\n").filter((l) => l.startsWith('{"sms"')).map((l) => JSON.parse(l)).at(-1);
    must(sms() && sms().sms === mine.phone, "הקוד לא נשלח לטלפון שבתיק");
    const code = /\d{6}/.exec(sms().text)[0];
    await cit.locator("input[autocomplete=one-time-code]").fill(code === "000000" ? "111111" : "000000");
    await cit.getByRole("button", { name: "להיכנס" }).click();
    await cit.getByText("הקוד לא נכון").waitFor();
    await cit.locator("input[autocomplete=one-time-code]").fill(code);
    await cit.getByRole("button", { name: "להיכנס" }).click();
    await cit.locator(".cz").waitFor();
    must(!cit.url().includes("?p="), "הקישור נשאר בשורת הכתובת");
    const seen = await cit.evaluate(() => fetch("/api/world").then((r) => r.json()).then((x) => x.world.people.map((p) => p.id)));
    must(seen.length === 1 && seen[0] === mine.id, "האזרח רואה אנשים אחרים");
    await shot(cit, "citizen-home");
    step("האזרח נכנס בקישור ובקוד, ורואה רק את עצמו");

    // 4. סגירת הגישה
    await s.getByRole("button", { name: "לסגור גישה" }).click();
    await s.getByText("הגישה נסגרה").waitFor();
    await cit.reload();
    await cit.locator(".cz").waitFor({ state: "detached" });
    must((await cit.evaluate(() => fetch("/api/me").then((r) => r.status))) === 401, "אחרי סגירה עדיין מחובר");
    step("אחרי סגירת הגישה האזרח לא נכנס");

    must(!errors.length, errors.join("\n"));
    console.log("עבר: גישה");
  } finally {
    await b.close();
    srv.removeAllListeners("exit");
    srv.kill("SIGKILL");
    await db.end();
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
