// האתר המורכב, כפי שיעלה: המערכת בכתובת הראשית, המסלול ב-show/, והגרסה הקודמת ב-v04/.
// בודק שכל כתובת ישנה עדיין מגיעה לאותו מקום, ושהעותק שנשמר במכשיר לא מחליף דף של גרסה אחרת.
// הרצה: node apps/sal/ops/site.cjs <תיקיית האתר>   או   node apps/sal/ops/site.cjs https://...
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const arg = process.argv[2];
const must = (x, what) => { if (!x) throw new Error(`נכשל: ${what}`); };
const step = (x) => console.log(`✓ ${x}`);
const live = /^https?:/.test(arg || "");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
let stuck = false;

function serve() {
  const root = path.resolve(arg);
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      if (stuck) return void q.socket.destroy();
      const u = decodeURIComponent(q.url.split("?")[0]);
      let f = path.join(root, u.replace(/^\/sal-ishi-v2/, ""));
      if (!f.startsWith(root)) return void r.writeHead(403).end();
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
      if (!fs.existsSync(f)) return void r.writeHead(404).end();
      r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(r);
    }).listen(0, () => ok(s));
  });
}

(async () => {
  must(arg, "חסרה תיקייה או כתובת");
  const srv = live ? null : await serve();
  const base = live ? arg.replace(/\/?$/, "/") : `http://localhost:${srv.address().port}/sal-ishi-v2/`;
  const proxy = live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {};
  const b = await chromium.launch(proxy);
  try {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: live });
    const p = await cx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    const text = async (u) => { await p.goto(base + u); await p.waitForFunction(() => document.body.innerText.trim().length > 40); return p.locator("body").innerText(); };

    must(/נתוני תרגול/.test(await text("")), "בכתובת הראשית המערכת החדשה, עם הודעה שהנתונים בדויים");
    await p.locator(".enter button").first().click();
    await p.waitForFunction(() => !document.querySelector(".enter"));
    step("הכתובת הראשית היא המערכת החדשה, ואפשר להיכנס");

    await text("show/");
    await p.getByRole("button", { name: "לבנות לחיים שבוע" }).waitFor();
    step("המסלול המודרך ב-show/");

    must(/הזדקנות מיטבית/.test(await text("v04/")), "הגרסה הקודמת ב-v04/");
    must(/רונית/.test(await text("v04/#/coordinator")), "מסך פנימי בגרסה הקודמת");
    step("הגרסה הקודמת שלמה ב-v04/");

    for (const h of ["#/coordinator", "#/citizen", "#/executive"]) {
      await p.goto("about:blank");
      await p.goto(base + h);
      await p.waitForURL((u) => u.pathname.endsWith("/v04/") && u.hash === h);
    }
    step("קישור ישן למסך פנימי ממשיך לגרסה הקודמת, באותו מסך");

    for (const u of ["field/", "hq/", "next/", "merge/", "booth/"]) {
      if (!live && !fs.existsSync(path.join(arg, u))) { console.log(`- ${u} לא נמצא בהרכבה הזאת`); continue; }
      must((await text(u)).length > 40, u);
      step(`${u} עונה`);
    }
    must(errs.length === 0, `שגיאות בדף: ${errs.join(" | ")}`);

    if (!live) {
      const fresh = await b.newContext();
      const q = await fresh.newPage();
      await q.goto(`${base}show/`);
      await q.evaluate(() => caches.open("sal-ishi-v05"));
      await q.goto(base);
      await q.evaluate(() => navigator.serviceWorker.ready);
      await q.waitForFunction(() => !!navigator.serviceWorker.controller);
      must(await q.evaluate(() => caches.has("sal-ishi-v05")), "העותק השמור של הדוכן לא נמחק");
      await fresh.close();
      step("העותק השמור של הדוכן נשאר");

      await p.goto(base);
      await p.evaluate(() => navigator.serviceWorker.ready);
      await p.reload();
      await p.waitForFunction(() => !!navigator.serviceWorker.controller);
      stuck = true;
      must(/נתוני תרגול|היום/.test(await text("")), "הכתובת הראשית נפתחת בלי רשת");
      for (const u of ["v04/", "show/", "booth/"]) {
        const got = await p.goto(base + u).then((r) => (r ? r.text() : ""), () => "");
        must(!got.includes("<title>הסל האישי</title>"), `בלי רשת, ${u} לא מתחלף במערכת החדשה`);
      }
      step("בלי רשת: המערכת נפתחת, ואף גרסה אחרת לא מתחלפת בה");
    }
    console.log("עבר: האתר המורכב");
  } finally {
    await b.close();
    srv?.closeAllConnections();
    srv?.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
