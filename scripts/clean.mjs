// תנאי הסיום של חבילה 1: בבנייה של מסכי העבודה אין דמויות הדגמה, בורר תפקידים, הזזת זמן או פס הסבר.
// node scripts/clean.mjs <תיקייה>...   סורק את הקבצים הבנויים ונכשל על כל שריד.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** מה אסור שיהיה בבנייה, לפי נושא. כל ביטוי נבדק מול הטקסט של כל קובץ */
export const BANNED = {
  "דמויות הדגמה": [/(?<![א-ת])[ולבשמ]?רונית(?![א-ת])/, /(?:של|את|עם|אצל|לפתוח את) חיים(?![א-ת])/, /חיים, 78/, /"first\\*":\\*"חיים/, /Ронит|رونيت/, /=\s*["'`]pz-/],
  "בורר תפקידים": [/["'`]roles["'`]/, /["'`]rsel["'`]/, /\.roles\b|\.rsel\b/],
  "הזזת זמן": [/היום הבא/, /עבר (?:יום|שבוע)["'`]/, /\{\s*t:\s*["'`]tick["'`]/],
  "פס הסבר": [/["'`]intro["'`]/, /\.intro\b/, /מה רואים כאן/, /זה המסך של/, /זה הטלפון של/],
  "מסלול מודרך וניסיון": [/מגמלה לצמיחה/, /לראות איך זה עובד/, /המסלול המודרך/, /ניסיון עם משתתפים/, /["'`]guide["'`]\s*,\s*k:/],
  "סימולציה": [/["'`]att3["'`]/, /שלחו מסמך מעודכן/, /דיווחו נוכחות באיחור/, /שיחה בשגרה, הפנייה נסגרה/],
};
/** בבנייה מול השרת אין גם נתוני תרגול: אין שכונה, מפעיל או מלווה שהגיעו מהקוד */
export const PRACTICE = { "נתוני תרגול": [/פסגת זאב/, /עמותת שכנים/, /סטודיו תנועה/, /תלפיות מזרח/] };

const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(d, f.name)) : [path.join(d, f.name)]));
/** השרידים שנמצאו בתיקייה. ריק: הבנייה נקייה */
export function dirty(dir, { practice = true, skip = () => false } = {}) {
  const out = [];
  const xs = files(dir).filter((f) => /\.(js|mjs|css|html|json|svg)$/.test(f) && !skip(path.basename(f)));
  if (!xs.length) throw new Error(`אין מה לבדוק ב-${dir}`);
  for (const f of xs) {
    const text = fs.readFileSync(f, "utf8");
    for (const [name, res] of Object.entries({ ...BANNED, ...(practice ? {} : PRACTICE) })) for (const re of res) {
      const m = re.exec(text);
      if (m) out.push({ name, file: path.relative(dir, f), found: text.slice(Math.max(0, m.index - 30), m.index + 50).replace(/\s+/g, " ") });
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let n = 0;
  for (const d of process.argv.slice(2)) {
    // רק בגרסת הקישור יש נתוני תרגול. בשרת הם בקובץ נפרד, שנטען רק ב-MODE=demo
    const xs = dirty(d, { practice: path.basename(d) === "sal", skip: (f) => f.startsWith("practice-") && path.basename(d) === "server" });
    for (const x of xs) console.error(`${d}: ${x.name} ב-${x.file}: ${x.found}`);
    n += xs.length;
    if (!xs.length) console.log(`${d}: נקי`);
  }
  if (n || process.argv.length < 3) process.exit(1);
}
