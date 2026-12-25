// דף ההוכחות. מריץ את כל הבדיקות ובונה מהתוצאות דף אחד: dist/proof/index.html. אף מספר בו לא נכתב ביד.
// הרצה: TEST_DATABASE_URL=postgres://... npm run proof     (מוחק את הסכמות, רק מול מסד בדיקות. דורש Playwright ב-NODE_PATH)
// PROOF_LOAD="16000 60 5" קובע את מבחן העומס: אנשים, שניות, רשויות. מבחן העומס רץ במסד נפרד, בשם המסד ועוד _load
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist/proof");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "proof-"));
const db = process.env.TEST_DATABASE_URL;
if (!db) { console.error("חסר TEST_DATABASE_URL"); process.exit(1); }

const run = (cmd, args, env = {}) => {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd: root, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 20 * 60_000 });
  const text = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (r.status !== 0) console.log(text.split("\n").slice(-30).join("\n"));
  return { ok: r.status === 0, text };
};
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();

const builds = ["field-server", "sal-single", "show", "sal"].map((b) => ({ name: b, ok: run("npm", ["run", `build:${b}`]).ok }));

const suites = [["engine", "המנוע: הכללים וההרשאות"], ["sal", "המסכים, בדפדפן"], ["server", "השרת, מול Postgres"]].map(([id, title]) => {
  const file = path.join(tmp, `${id}.json`);
  const r = run("npm", ["run", "test", "-w", `@sal-ishi/${id}`, "--", "--reporter=default", "--reporter=json", `--outputFile.json=${file}`], { PROOF_DIR: tmp });
  const json = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { testResults: [] };
  const tests = json.testResults.flatMap((f) => f.assertionResults.map((t) => ({ file: path.basename(f.name), group: t.ancestorTitles.join(" / "), name: t.title, status: t.status })));
  return { id, title, ok: r.ok && tests.length > 0, tests };
});
const all = suites.flatMap((s) => s.tests.map((t) => ({ ...t, suite: s.title })));
// שמונת הניסיונות, כמו שקרו בפועל בכל אחד משלושת מצבי ההרצה
const modes = [["engine", "מנוע"], ["browser", "דפדפן"], ["server", "שרת"]].map(([id, title]) => {
  const file = path.join(tmp, `bypass-${id}.json`);
  return { title, tries: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [] };
});
const tries = modes[0].tries.map((x, i) => ({ ...x, by: modes.map((m) => { const y = m.tries[i]; return !!y && y.say === x.say && y.added === 0; }) }));
const blocked = modes.every((m) => m.tries.length === tries.length) && tries.length > 0 && tries.every((x) => x.by.every(Boolean)) && all.filter((t) => t.file === "bypass.test.ts").every((t) => t.status === "passed");
const restore = all.filter((t) => /שחזור|גיבוי/.test(t.name));

/** מסד נפרד למבחן העומס, כדי שלא ימחק את מסד הבדיקות באמצע */
const loadUrl = new URL(db);
loadUrl.pathname = `${loadUrl.pathname}_load`;
const admin = new pg.Client({ connectionString: db });
await admin.connect();
const name = loadUrl.pathname.slice(1);
if (!(await admin.query("select 1 from pg_database where datname = $1", [name])).rowCount) await admin.query(`create database "${name.replaceAll('"', "")}"`);
await admin.end();
const size = (process.env.PROOF_LOAD ?? "16000 60 5").split(/\s+/);
const lr = run("npm", ["run", "load", "-w", "@sal-ishi/server", "--", ...size], { LOAD_DATABASE_URL: loadUrl.href });
let load = null;
try { load = JSON.parse(lr.text.slice(lr.text.indexOf("\n{") + 1, lr.text.lastIndexOf("}") + 1)); } catch { /* בלי תוצאה: מוצג ככישלון */ }
const loadOk = lr.ok && !!load && load.errors === 0 && load.sameAfterRebuild;

const scenarios = [
  ["monday", "יום שני: מפעיל, מלווה, רכזת ובקרה כספית"], ["month-close", "סגירת חודש, כולל תיקון בדיעבד ותשלום שחזר"], ["roll", "דיווח נוכחות במקלדת בלבד"],
  ["nav", "כל כפתור נראה ולא מוסתר"], ["setup-day", "יום הקמה של שכונה, מקובץ Excel"], ["offline-day", "יום עבודה בלי רשת וסנכרון"], ["access-day", "200 משתמשים מקובץ וכניסה בקישור אישי"], ["show", "המסלול המודרך מקצה לקצה"], ["value", "הערך של כל דלת כניסה, גם באותיות גדולות"],
].map(([id, title]) => {
  const r = run("node", [`apps/sal/ops/${id}.cjs`]);
  return { id, title, ok: r.ok, said: r.text.trim().split("\n").pop() };
});

const a11yFile = path.join(tmp, "a11y.json");
const ar = run("node", ["apps/sal/ops/a11y.cjs"], { A11Y_OUT: a11yFile });
const a11y = fs.existsSync(a11yFile) ? JSON.parse(fs.readFileSync(a11yFile, "utf8")) : null;

const passed = (xs) => xs.filter((t) => t.status === "passed").length;
const checks = [
  ["בנייה", builds.every((b) => b.ok), `${builds.filter((b) => b.ok).length} מתוך ${builds.length}`],
  ...suites.map((s) => [s.title, s.ok, `${passed(s.tests)} מתוך ${s.tests.length}`]),
  ["ניסיונות עקיפה נחסמים", blocked, `${new Set(tries.map((x) => x.n)).size} ניסיונות, בשלושה מצבי הרצה`],
  ["תרחישים בדפדפן", scenarios.every((s) => s.ok), `${scenarios.filter((s) => s.ok).length} מתוך ${scenarios.length}`],
  ["עומס", loadOk, load ? `${load.people.toLocaleString("he-IL")} אנשים, ${load.errors} שגיאות` : "לא הושלם"],
  ["גיבוי ושחזור", restore.length > 0 && passed(restore) === restore.length, `${passed(restore)} מתוך ${restore.length}`],
  ["נגישות, סריקה אוטומטית", ar.ok && !!a11y, a11y ? `${a11y.screens} מסכים, ${a11y.violations.length} סוגי ליקויים` : "לא הושלמה"],
];
const version = { commit: git("rev-parse", "--short", "HEAD"), branch: process.env.GITHUB_HEAD_REF || git("rev-parse", "--abbrev-ref", "HEAD"), dirty: git("status", "--porcelain") !== "", at: new Date().toISOString(), machine: `${os.cpus().length} ליבות, ${Math.round(os.totalmem() / 2 ** 30)}GB` };

const e = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const mark = (ok) => `<b class="${ok ? "ok" : "no"}">${ok ? "עבר" : "נכשל"}</b>`;
const table = (head, rows) => `<div class="t"><table><thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const list = (tests) => table(["קבוצה", "בדיקה", "תוצאה"], tests.map((t) => [e(t.group), e(t.name), mark(t.status === "passed")]));

const html = `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>הסל האישי - דף הוכחות</title>
<style>
body{font:16px/1.5 Heebo,Arial,sans-serif;max-width:960px;margin:0 auto;padding:24px 16px;color:#17202a;background:#fff}
h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.15rem;margin:28px 0 8px}
.t{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #dde3ea;padding:6px 8px;text-align:right;vertical-align:top}
.ok{color:#11603a}.no{color:#a11d1d}.sub{color:#4a5866}summary{cursor:pointer;padding:6px 0}
</style></head><body>
<h1>הסל האישי: דף הוכחות</h1>
<p class="sub">נוצר אוטומטית ${e(new Date(version.at).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }))} | גרסה ${e(version.commit)} (${e(version.branch)})${version.dirty ? " | כולל שינויים שלא נשמרו" : ""} | מכונה: ${e(version.machine)} | נתונים בדויים בלבד</p>
${table(["מה נבדק", "תוצאה", "היקף"], checks.map(([t, ok, n]) => [e(t), mark(ok), e(n)]))}
<h2>ניסיונות עקיפה</h2>
${table(["#", "הניסיון", "מה המערכת ענתה", ...modes.map((m) => m.title)], tries.map((x) => [x.n, e(x.title), e(x.say), ...x.by.map(mark)]))}
<h2>עומס</h2>
${load ? table(["מדד", "תוצאה"], [
  ["אנשים / רשויות", `${load.people.toLocaleString("he-IL")} / ${load.authorities}`], ["משתמשים מחוברים יחד", load.users], ["משך", `${load.seconds} שניות`],
  ["קריאות / כתיבות", `${load.reads.toLocaleString("he-IL")} / ${load.writes.toLocaleString("he-IL")}`],
  ["זמן טעינת מסך, חציון / אחוזון 95", `${load.readP50} / ${load.readP95} אלפיות שנייה`], ["זמן רישום פעולה, חציון / אחוזון 95", `${load.writeP50} / ${load.writeP95} אלפיות שנייה`],
  ["מדדים ארציים, אחוזון 95", `${load.nationalP95} אלפיות שנייה`], ["שגיאות", load.errors], ["המצב זהה אחרי בנייה מחדש מהאירועים", load.sameAfterRebuild ? "כן" : "לא"], ["זיכרון השרת", `${load.serverMB}MB`],
]) : `<p class="no">המבחן לא הושלם</p>`}
<h2>תרחישים בדפדפן</h2>
${table(["תרחיש", "תוצאה", "שורת הסיום"], scenarios.map((s) => [e(s.title), mark(s.ok), e(s.said)]))}
<h2>נגישות</h2>
<p>סריקה אוטומטית לפי WCAG 2.1 AA, במחשב ובטלפון. ${a11y ? `${a11y.screens} מסכים, ${a11y.violations.length} סוגי ליקויים.` : "הסריקה לא הושלמה."}</p>
${a11y?.violations.length ? table(["ליקוי", "חומרה", "היכן"], a11y.violations.map((v) => [e(v.help), e(v.impact), e(v.where.join(" | "))])) : ""}
<h2>גיבוי ושחזור</h2>
${list(restore)}
<h2>כל הבדיקות</h2>
${suites.map((s) => `<details><summary>${e(s.title)}: ${passed(s.tests)} מתוך ${s.tests.length} ${mark(s.ok)}</summary>${list(s.tests)}</details>`).join("")}
<h2>מה הדף לא מוכיח</h2>
<ul>
<li>שמלווה, מפעיל ורכזת שלא היו בפיתוח מסיימים את המשימות לבד. זה נבדק רק עם אנשים.</li>
<li>עומס ושחזור בסביבה של ספק. כאן הם נמדדו על המכונה שרשומה למעלה.</li>
<li>נגישות מלאה. סריקה אוטומטית לא מחליפה בדיקה עם קורא מסך ועם משתמשים.</li>
<li>חיבור לספק הזדהות, לספק הודעות ולמערכת כספים אמיתיים.</li>
</ul>
</body></html>
`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), html);
fs.writeFileSync(path.join(out, "proof.json"), JSON.stringify({ version, checks: checks.map(([title, ok, size]) => ({ title, ok, size })), load, scenarios, bypass: tries, accessibility: a11y }, null, 1));
for (const [t, ok, n] of checks) console.log(`${ok ? "עבר " : "נכשל"}  ${t}: ${n}`);
process.exit(checks.every((c) => c[1]) ? 0 : 1);
