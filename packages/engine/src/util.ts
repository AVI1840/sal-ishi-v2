// מחוללים דטרמיניסטיים ותאריכים. יום 0 הוא יום שלישי, כברירת מחדל 22.12.2026.
export let EPOCH = Date.UTC(2026, 11, 22);
export const wd = (d: number) => (((d + 2) % 7) + 7) % 7;
export const date = (d: number) => new Date(EPOCH + d * 864e5);
/** יום במערכת כתאריך בשדה קלט, ובחזרה */
export const iso = (d: number) => date(d).toISOString().slice(0, 10);
export const fromIso = (s: string) => Math.round((Date.parse(s) - EPOCH) / 864e5);
export const DOW = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
export const DOWS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
export const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
export const dm = (d: number) => `${date(d).getUTCDate()}.${date(d).getUTCMonth() + 1}`;
export const monthName = (d: number) => MONTHS[date(d).getUTCMonth()]!;
/** היום הראשון של החודש שבו נמצא היום d, והיום הראשון של החודש הבא */
const ms = new Map<number, number>();
const me = new Map<number, number>();
/** מזיז את יום 0 ליום שלישי אחר. רק לנתוני תרגול, ורק בשבועות שלמים */
export function setEpoch(t: number) {
  if ((t - EPOCH) % (7 * 864e5)) throw new Error("setEpoch: whole weeks only");
  EPOCH = t;
  ms.clear();
  me.clear();
}
export function monthStart(d: number) {
  let v = ms.get(d);
  if (v === undefined) ms.set(d, (v = d - date(d).getUTCDate() + 1));
  return v;
}
export function monthEnd(d: number) {
  let v = me.get(d);
  if (v === undefined) {
    const x = date(d);
    me.set(d, (v = Math.round((Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1) - EPOCH) / 864e5)));
  }
  return v;
}
export function rel(d: number, now: number): string {
  const k = d - now;
  if (k === 0) return "היום";
  if (k === 1) return "מחר";
  if (k === 2) return "מחרתיים";
  if (k === -1) return "אתמול";
  if (k > 0 && k < 7) return `ביום ${DOW[wd(d)]}`;
  return `${DOW[wd(d)]}, ${dm(d)}`;
}
export const ago = (n: number) => (n <= 0 ? "היום" : n === 1 ? "אתמול" : n === 2 ? "לפני יומיים" : n < 14 ? `לפני ${n} ימים` : n < 60 ? `לפני ${Math.round(n / 7)} שבועות` : `לפני ${Math.round(n / 30)} חודשים`);

export function hash(...xs: (string | number)[]): number {
  let h = 2166136261;
  const s = xs.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const sum = <X,>(xs: X[], f: (x: X) => number) => xs.reduce((a, x) => a + f(x), 0);
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const num = (x: number) => Math.round(x).toLocaleString("he-IL");
/** היום לפי שעון ישראל, במספור של המערכת. אותו חישוב בשרת ובמכשיר */
export function today(now = new Date()): number {
  const [d, m, y] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem" }).format(now).split("/").map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5);
}
