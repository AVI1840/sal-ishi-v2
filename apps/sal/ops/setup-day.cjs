// יום הקמה מלא דרך המסכים, על שרת ריק: שכונה, מפעילים, קבוצות, צוות, קליטה מקובץ Excel, שיבוץ ופתיחה.
// דורש: npm run build:field-server, ו-TEST_DATABASE_URL של מסד בדיקות (הסכמות נמחקות).
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "../../..");
const PORT = 8137;
const base = `http://localhost:${PORT}`;
const XLSX = path.join(root, "apps/sal/test/fixtures/setup-200.xlsx");
const PROVIDERS = ["עמותת שכנים", "מתנ״ס"];
const DOCS = 5;

async function main() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("חסר TEST_DATABASE_URL");
  const out = path.join(root, "dist/setup-server.mjs");
  await esbuild.build({ entryPoints: [path.join(root, "apps/server/ops/setup-server.ts")], outfile: out, bundle: true, platform: "node", format: "esm", external: ["pg"], loader: { ".sql": "text" }, logLevel: "warning" });
  const srv = spawn("node", [out], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
  const b = await chromium.launch();
  const t0 = Date.now();
  try {
    await new Promise((ok, no) => { srv.stdout.on("data", (d) => String(d).includes("up") && ok()); srv.on("exit", (c) => no(new Error(`השרת נפל: ${c}`))); });
    const errors = [];
    const open = async (user) => {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
      const p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(base);
      await p.locator(".enter button").filter({ has: p.locator("b", { hasText: new RegExp(`^${user}$`) }) }).click();
      await p.waitForSelector(".ws nav button");
      return p;
    };
    const go = async (p, hash) => { await p.goto(`${base}/#${hash}`); await p.waitForSelector(".page h1"); };
    const step = (x) => console.log(`✓ ${x}`);
    const hq = await open("מטה");
    const co = await open("רכזת");

    await go(hq, "manage-launch");
    await hq.getByRole("button", { name: /שכונה חדשה|להקים שכונה/ }).first().click();
    await hq.getByLabel("שם השכונה או היישוב").fill("נווה בדיקה");
    await hq.getByLabel("רשות מקומית").fill("רשות בדיקה");
    await hq.locator('[role=dialog] .btn.main').last().click();
    await hq.getByRole("heading", { name: "נווה בדיקה" }).waitFor();
    step("המטה פתח שכונה בהקמה");

    await go(co, "manage-services_prov");
    for (const name of PROVIDERS) {
      await co.getByPlaceholder("שם מפעיל חדש").fill(name);
      await co.getByRole("button", { name: "להוסיף מפעיל" }).click();
      await co.getByRole("button", { name, exact: true }).click();
      for (let i = 0; i < DOCS; i++) { await co.getByRole("button", { name: "התקבל, בתוקף לשנה" }).first().click(); await co.waitForTimeout(150); }
      await co.getByRole("button", { name: "סגירה" }).click();
    }
    step("שני מפעילים עם מסמכים");

    await go(co, "manage-services");
    const TYPES = ["club", "games", "choir", "gym", "chair", "walk", "talkgrp", "give", "talk", "phone1", "phoneg", "support", "bars", "watch", "aids"];
    for (const [i, key] of TYPES.entries()) {
      await co.getByRole("button", { name: "להוסיף קבוצה" }).click();
      const d = co.getByRole("dialog");
      await d.getByLabel("סוג שירות").selectOption(key);
      await d.getByLabel("מפעיל").selectOption(PROVIDERS[i % 2]);
      const hour = d.getByLabel("שעה");
      if (await hour.count()) await hour.fill(`${String(8 + (i % 9)).padStart(2, "0")}:00`);
      await d.getByLabel("מקום", { exact: true }).fill("המתנ״ס");
      await d.getByRole("button", { name: "להוסיף לתוכנית" }).click();
      await d.waitFor({ state: "detached" });
    }
    step(`${TYPES.length} שירותים בתוכנית`);

    await go(co, "manage-team");
    const need = 3;
    for (let i = 0; i < need; i++) {
      await co.getByRole("button", { name: "להוסיף מלווה" }).first().click();
      const d = co.getByRole("dialog");
      await d.getByRole("textbox").first().fill(`מלווה ${i + 1}`);
      await d.locator(".btn.main").last().click();
      await d.waitFor({ state: "detached" });
    }
    step(`${need} מלוות`);

    await go(co, "manage-intake");
    await co.getByRole("button", { name: "לקלוט קובץ זכאים" }).click();
    await co.locator('input[type="file"]').setInputFiles(XLSX);
    await co.getByRole("button", { name: "לקלוט 200 אנשים" }).click();
    await co.getByText("נקלטו 200 אנשים חדשים").waitFor();
    step("200 איש נקלטו מקובץ Excel");
    await co.getByRole("button", { name: /^לשבץ \d+ אנשים$/ }).click();
    await co.getByRole("heading", { name: "כולם משובצים" }).waitFor();
    step("כולם שובצו");

    for (const [p, names] of [[hq, ["הסכם עם הרשות המקומית", "אישור פרטיות ואבטחת מידע"]], [co, ["הדרכת מלוות ומפעילים", "יום תרגול מלא"]]]) {
      await go(p, "manage-launch");
      for (const name of names) await p.locator(".gates li", { hasText: name }).getByRole("button", { name: "לאשר" }).click();
    }
    const openBtn = co.getByRole("button", { name: "לפתוח את נווה בדיקה" });
    await co.waitForFunction(() => !!document.querySelector(".gates") && [...document.querySelectorAll(".gates li")].every((x) => x.classList.contains("ok")), null, { timeout: 10000 })
      .catch(async () => { throw new Error("שערים פתוחים: " + (await co.locator(".gates li:not(.ok)").allInnerTexts()).join(" | ")); });
    await openBtn.click();
    await co.getByRole("heading", { name: "אין שכונה בהקמה" }).waitFor();
    step("השכונה נפתחה");
    if (errors.length) throw new Error(`שגיאות בדף: ${errors.join("; ")}`);
    console.log(`עבר: יום הקמה, ${Math.round((Date.now() - t0) / 1000)} שניות מכונה`);
  } finally {
    await b.close();
    srv.kill();
  }
}
main().catch((e) => { console.log(e.message.split("\n").slice(0, 20).join("\n")); process.exit(1); });
