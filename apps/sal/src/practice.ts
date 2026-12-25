// נתוני תרגול בדפדפן. נטען רק בבנייה שלא מחוברת לשרת.
// אותם כללים ואותן הרשאות כמו בשרת: כל פעולה עוברת ב-step, והמסך מקבל רק את מה שב-view.
import { view, type User } from "@sal-ishi/engine/access";
import { ENGINE, keep, step, type Book, type Identity } from "@sal-ishi/engine/step";
import type { Action, World } from "@sal-ishi/engine/types";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";
import { answer, net } from "./link";
import "./practiceNames";
import { attach, emit, release } from "./store";

const KEY = "sal-field-1";
/** שורה קבועה בכל מסך, כדי שאיש לא יחשוב שאלה אנשים אמיתיים */
export const NOTE = "נתוני תרגול. האנשים והמספרים בדויים";
interface Saved { day: string; who: string; log: { u: string; a: Action; v: number }[] }
/** היום לפי השעון של המכשיר, בצורה 2026-12-23 */
const today = () => new Date().toLocaleDateString("sv");
function read(): Saved {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    // ביום חדש מתחילים מנתונים נקיים, כי התאריכים מחושבים לפי היום
    if (x && x.day === today()) return { ...x, who: whoHere() };
    return { day: today(), who: whoHere(), log: [] };
  } catch {
    return { day: today(), who: whoHere(), log: [] };
  }
}
/** מי נכנס נשמר לכל חלון בנפרד, והנתונים משותפים: כך אפשר לעבוד בשני תפקידים זה לצד זה */
function whoHere(who?: string): string {
  try {
    if (who !== undefined) sessionStorage.setItem(KEY, who);
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return who ?? "";
  }
}
function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* אין אחסון: ממשיכים בזיכרון */
  }
}

let saved = read();
let full: World | null = null;
const user = (id: string): User | undefined => USERS.find((u) => u.id === id);
const STAFF = Object.fromEntries(USERS.filter((u) => u.role !== "citizen").map((u) => [u.id, u.name]));

/** השמות מקליטת קבצים נשמרים בנפרד מהרישום, כמו בשרת */
const names = new Map<string, Identity>();
const book: Book = { who: (x) => names.get(x), record: (_, ids) => keep(names, ids), samplesOnly: true };
/** זריקה: הביצוע נקטע, וצריך לבנות מחדש */
const doIt = (w: World, u: User, a: Action) => step(w, u, a, book);

/** בונה את העולם ומריץ עליו את הפעולות השמורות, לפי הסדר */
function build() {
  full = world();
  names.clear();
  const done: Saved["log"] = [];
  for (const e of saved.log) {
    const u = user(e.u);
    if (!u || e.v > ENGINE) break;
    try {
      if (!doIt(full, u, e.a).ok) break;
    } catch {
      break;
    }
    done.push(e);
  }
  if (done.length !== saved.log.length) {
    // פעולה שלא עברה: מה שאחריה תלוי בה, ולכן בונים שוב רק עד אליה
    saved.log = done;
    write();
    build();
  }
}
function render() {
  const me = user(saved.who) ?? null;
  net.me = me;
  // שמות המשתמשים, כדי להציג מי דיווח ומי תיקן
  net.world = me && full ? { ...view(full, me), staff: STAFF } : null;
  net.note = NOTE;
  emit();
}

export function start() {
  attach((a, quiet) => {
    const me = user(saved.who);
    if (!full || !me) return;
    try {
      const r = doIt(full, me, a);
      if (r.ok) {
        saved.log.push({ u: me.id, a, v: ENGINE });
        write();
      }
      // צפייה בתיק נרשמת לבד, ולכן אין מה להודיע
      if (!r.ok || (a.t !== "view" && !quiet)) answer(r.ok, r.say);
    } catch {
      build();
      answer(false, "הפעולה לא בוצעה. לנסות שוב");
    }
    render();
  });
  addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    saved = read();
    if (full) build();
    render();
  });
  if (saved.who) build();
  render();
}
export function enter(id: string) {
  release();
  saved.who = id;
  whoHere(id);
  answer(true, "");
  write();
  if (!full) build();
  render();
}
export function leave() {
  release();
  saved.who = "";
  whoHere("");
  render();
}
export function restart() {
  release();
  saved.log = [];
  answer(true, "");
  write();
  build();
  render();
}

const OPS = (u: User) => (u.hq ? "ניהול ארצי" : u.id === "fin2" ? "חשבות" : u.fin ? "בקרה כספית" : u.prof ? "הגורם המקצועי" : "רכזת שכונה");
const ROLE = { citizen: "אזרח", companion: "מלווה", provider: "מפעיל שירות", state: "מדינה" } as const;
/** שש דלתות הכניסה: מי, מה מקבלים שם, ולאן מגיעים */
const DOORS: { id: string; title: string; sub: string; icon: string; view?: string }[] = [
  { id: "haim", title: "אזרח", sub: "בוחרים מה לעשות השבוע, ורואים כמה נשאר", icon: "User" },
  { id: "ronit", title: "מלווה", sub: "למי להתקשר היום, ומה להציע", icon: "HeartHandshake" },
  { id: "studio", title: "מפעיל שירות", sub: "מי הגיע, וכמה מגיע לתשלום", icon: "ClipboardCheck" },
  { id: "ops", title: "ניהול ספקים", sub: "איזה ספק צריך טיפול, ומה עושים", icon: "Handshake", view: "manage-sups" },
  { id: "state", title: "מדינה", sub: "מה עובד, ואיפה להחליט עכשיו", icon: "Target" },
  { id: "state", title: "מאחורי הקלעים", sub: "איך ההמלצה נבחרה, ומה אפשר לשנות", icon: "SlidersHorizontal", view: "state-back" },
];
/** שש הדלתות של מסך הכניסה */
export const doors = () => DOORS.map((d) => ({ ...d, door: true }));
/** מי שאפשר להיכנס בשמו, לפי סדר העבודה ביום */
export const roles = () => ["ronit", "studio", "ops-pz", "fin", "fin2", "ops", "prof", "state", "haim"].map((id) => user(id)!).map((u) => ({ id: u.id, title: u.role === "ops" ? OPS(u) : ROLE[u.role], sub: u.name })).map((x) => (x.sub === x.title ? { ...x, sub: "" } : x));
