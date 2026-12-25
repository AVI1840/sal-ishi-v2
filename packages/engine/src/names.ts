// שם לכל פעולה, במילים של מי שעושה אותה. לפס "לא נקלטה" ולטבלת ההרשאות.
import type { User } from "./access";
import type { Action } from "./types";

export const ACTION_NAMES: Record<Action["t"], string> = {
  tick: "קידום היום", rules: "שינוי כללים", decide: "החלטת מטה",
  enroll: "רישום לשירות", propose: "הצעה לשירות", leave: "הפסקת שירות", swap: "החלפת שירות", cancel: "ביטול הגעה", answer: "תשובה להצעה", guest: "שיוך אורח",
  limit: "שאלת הבטיחות", prefs: "העדפות", felt: "איך היה במפגש", callback: "בקשה לשיחה", goals: "מה חשוב ומה מקשה", family: "שיתוף עם המשפחה",
  talk: "תיעוד שיחה", noanswer: "לא הייתה תשובה", dismiss: "לא להציע שוב", asked: "ביקוש לשירות שאין", welcome: "שיחת היכרות", measure: "שאלות המדידה",
  review: "בדיקה תקופתית", track: "מסלול ליווי", stage: "שלב התפתחות", spent: "זמן ליווי", exit: "יציאה מהתוכנית", edit: "עדכון פרטים",
  disc: "הנחה", appeal: "ערעור", meal: "ארוחות", contrib: "תרומה לקהילה", view: "פתיחת תיק", book: "קביעת שיחה או ביקור", hospital: "עדכון אשפוז",
  case: "דיווח על אירוע", caseset: "סגירת אירוע", suggest: "הצעת שירות מהשטח",
  roll: "נוכחות בנוסח ישן", pay: "תשלום בנוסח ישן", payref: "אסמכתה בנוסח ישן",
  report: "דיווח נוכחות", fix: "תיקון נוכחות", fixask: "בקשת תיקון", fixset: "החלטה בבקשת תיקון", svcoff: "ביטול מפגש", deliver: "אישור אספקה",
  verify: "אימות הגעה", verifyset: "הכרעה באימות", approve: "אישור תשלום", transfer: "רישום תשובת הכספים",
  import: "קליטת זכאים", assign: "שיבוץ למלווה", compadd: "מלווה חדשה", compend: "סיום עבודת מלווה", away: "היעדרות מלווה", back: "חזרת מלווה",
  prov: "מפעיל חדש", provdoc: "מסמך של מפעיל", svcadd: "קבוצה חדשה", svcset: "שינוי מצב קבוצה", svcmove: "שינוי מועד קבוצה", catalog: "עדכון הקטלוג",
  reqset: "החלטה בבקשה", sugset: "החלטה בהצעה מהשטח", comm: "הוצאה מתקציב הקהילה", nag: "תזכורת", nbadd: "שכונה חדשה", nbcheck: "תנאי לפתיחת שכונה", nbopen: "פתיחת שכונה",
};

const ROLE_NAMES = { companion: "מלווה", provider: "מפעיל שירות", citizen: "אזרח", state: "מטה התוכנית" } as const;
/** שם התפקיד של משתמש, לפי ההרשאות שלו */
export function roleName(u: User): string {
  if (u.role !== "ops") return ROLE_NAMES[u.role];
  if (u.fin) return "בקרה כספית";
  if (u.prof) return "גורם מקצועי";
  if (u.hq) return "ניהול ארצי";
  return u.admin && !u.nbs ? "מנהל משתמשים" : "רכז שכונה";
}
