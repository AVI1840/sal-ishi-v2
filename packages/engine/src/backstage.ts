// מאחורי הקלעים: בדיקת האלגוריתם על דמויות לדוגמה, וגבולות הפעולה של המערכת.
import { runs, tpl } from "./core";
import { SMALL } from "./data";
import { DROP, MIN_BEFORE, WEAK } from "./insight";
import { match, ranked, weigh, type Match } from "./match";
import type { AgentId, Person, Rules, World } from "./types";
import { pct } from "./util";

export interface Probe {
  id: string;
  name: string;
  about: string;
  /** מה שאפשר להציע, מהגבוה לנמוך */
  rows: Match[];
  /** מה סונן לפני הדירוג, ולמה */
  out: { name: string; why: string }[];
}
type Made = Pick<Person, "goals" | "barriers" | "mobility" | "alone" | "morning" | "g" | "limit">;
const PEOPLE: [string, number, string, (day: number) => Made][] = [
  ["אישה בת 78, לא נעים לה לצאת לבד", 78, "רוצה לפגוש אנשים ולשיר. גרה במרחק הליכה מהפעילויות.", (d) => ({ g: "f", goals: ["people", "create"], barriers: [{ id: "alone", since: d - 60 }], mobility: "walk", alone: true, morning: true })],
  ["גבר בן 82, חושש ליפול", 82, "רוצה לזוז בביטחון ושיהיה עם מי לדבר. הולך עם הליכון.", (d) => ({ g: "m", goals: ["move", "calm"], barriers: [{ id: "fall", since: d - 60 }], mobility: "walker", alone: false, morning: true })],
  ["אישה בת 86, מחכה לבירור לפני פעילות גופנית", 86, "רוצה ללמוד משהו חדש ולשמור על קשר עם המשפחה. קשה לה עם הטלפון.", (d) => ({ g: "f", goals: ["learn", "family"], barriers: [{ id: "digital", since: d - 60 }], mobility: "walk", alone: false, morning: false, limit: { st: "ask", day: d - 3, by: "" } })],
];
const HIDE = ["move", "same", "gate", "safe"];
/** שלוש דמויות שלא קיימות במערכת. שום דבר לא נרשם ולא נכנס למדד */
export function probe(w: World, nb = "pz"): Probe[] {
  return PEOPLE.map(([name, age, about, make], i) => {
    const p: Person = { ...make(w.day), id: `probe-${i + 1}`, first: name, last: "", age, level: 2, nb, comp: "", lang: "עברית", channel: "phone", joined: w.day - 30, lastContact: w.day, tries: 0, enr: [], led: [], dismissed: {}, share: false, meas: [] };
    const rows = ranked(w, p);
    const gone = new Map<string, string>();
    for (const s of w.services) if (s.nb === nb && runs(w, s)) {
      const m = match(w, p, s, true);
      if (m.block && HIDE.includes(m.block.code)) gone.set(tpl(s).short, m.block.text);
    }
    return { id: p.id, name, about, rows, out: [...gone].map(([n, why]) => ({ name: n, why })) };
  });
}

/** אותו דירוג עם משקלות אחרים. אותו חישוב כמו בהתאמה עצמה */
export const rerank = (rows: Match[], weights: Rules["weights"]): Match[] => rows.map((m) => {
  const layers = m.layers.map((l) => ({ ...l, weight: weights[l.id] }));
  return { ...m, layers, score: layers.some((l) => l.weight) ? weigh(layers) : 0 };
}).sort((a, b) => b.score - a.score);

/** מה מפסיק לקרות כשמכבים */
export const AGENT_EFFECT: Record<AgentId, string> = {
  map: "לא יוצעו קבוצות לפתיחה",
  update: "לא יוצעו תזכורות לספקים",
  match: "לא יוצגו \"נבחרו בשבילך\". הקטלוג והחיפוש נשארים",
  motivate: "לא יוצעו הצעות לעידוד",
  measure: "לא יופיעו תזכורות למדידה",
};

export type Group = "מה לא נעשה לבד" | "מי מחליט" | "על מה לא מסתכלים" | "איך בודקים";
/** כל שורה כאן היא כלל שרץ בקוד, ויש לה בדיקה */
export const LIMITS: { id: string; group: Group; text: string }[] = [
  { id: "no-write", group: "מה לא נעשה לבד", text: "הסוכנים רק קוראים את הנתונים. הם לא רושמים אדם, לא שולחים הודעה ולא משלמים." },
  { id: "safe", group: "מה לא נעשה לבד", text: "כשנאמר לאדם להימנע מפעילות, לא מוצעת פעילות גופנית עד שהדבר מתברר." },
  { id: "off", group: "מה לא נעשה לבד", text: "כיבוי סוכן לא מסתיר אירוע בטיחות, בקשה של אדם או תשלום מעוכב." },
  { id: "enroll", group: "מי מחליט", text: "לשירות רושמים רק האדם עצמו או המלווה שלו." },
  { id: "money", group: "מי מחליט", text: "תשלום מאשרים רק הניהול הארצי או מי שיש לו הרשאת כספים." },
  { id: "two-people", group: "מי מחליט", text: "מי שאישר חשבון לא רושם את ההעברה שלו." },
  { id: "rules", group: "מי מחליט", text: "כלל משנה רק מטה התוכנית. כל שינוי מקבל מספר גרסה ונרשם ביומן." },
  { id: "no-name", group: "על מה לא מסתכלים", text: "המטה לא מקבל שמות, מזהים או תיקים." },
  { id: "small", group: "על מה לא מסתכלים", text: `קבוצה של פחות מ-${SMALL} אנשים לא מוצגת.` },
  { id: "provider", group: "על מה לא מסתכלים", text: "ספק לא מקבל מטרות, קשיים, מידע על בריאות או טלפון." },
  { id: "blind", group: "על מה לא מסתכלים", text: "שם, טלפון וכתובת לא משפיעים על ההתאמה." },
  { id: "fair", group: "איך בודקים", text: "כשההתאמה פחות טובה לקבוצה של 30 אנשים ומעלה בפער של יותר מ-10 נקודות אחוז, זה מוצג." },
  { id: "slip", group: "איך בודקים", text: `ירידה בהגעות מסומנת רק אחרי ${MIN_BEFORE} הגעות לפחות בארבעה השבועות הקודמים, וכשנשארו ${pct(DROP)} מהן או פחות, כלומר ירידה של ${pct(1 - DROP)} ומעלה.` },
  { id: "swap", group: "איך בודקים", text: `לא מוצעת החלפה לשירות שפחות מ-${pct(WEAK)} מהאנשים עם אותו קושי התמידו בו.` },
];
