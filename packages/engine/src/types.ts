// המודל של סביבת העבודה. כל האנשים, המפעילים והכתובות בדויים.

export type Role = "citizen" | "companion" | "state" | "provider" | "ops";
/** חמש קטגוריות הליבה, ולצידן שכבת איכות חיים שאינה נספרת ברצפה או ביעד המימוש */
export type Cat = "belonging" | "health_function" | "resilience" | "digital" | "prevention_products" | "qol";
export type GoalId = "people" | "move" | "family" | "learn" | "create" | "give" | "calm";
export type BarrierId = "alone" | "fall" | "digital" | "hours" | "far" | "shy" | "mood";
export type Kind = "group" | "small" | "single" | "home" | "remote" | "product";
export type Mobility = "walk" | "walker" | "home";
export type Tier = "core" | "classes" | "qol";

export interface Template {
  key: string;
  name: string;
  /** שם קצר לשורות צפופות */
  short: string;
  cat: Cat;
  kind: Kind;
  tier: Tier;
  desc: string;
  price: number;
  goals: GoalId[];
  /** חסמים שמקשים להגיע לשירות הזה כל עוד לא טופלו */
  hard: BarrierId[];
  /** חסמים שהשירות עצמו עוזר לפתור */
  helps: BarrierId[];
  walker: boolean;
  prev: number;
  img: string;
  cap: number;
  /** שירות שנפתח רק באישור, לזמן מוגבל, ולא מוצע לכולם */
  gated?: boolean;
  /** הטבה: פעם אחת בכל מספר ימים */
  every?: number;
  /** פעילות שמאמצת את הגוף, בסוג שנקלט מקובץ */
  body?: boolean;
}

/** שורה בקובץ הקטלוג */
export interface CatalogRow {
  code: string;
  name: string;
  cat: Cat;
  kind: Kind;
  price: number;
  cap: number;
  body: boolean;
  classes: boolean;
  desc?: string;
}
export interface Service {
  id: string;
  tpl: string;
  /** ההגדרה בזמן פתיחת הקבוצה, לסוג שנקלט מקובץ */
  own?: Template;
  nb: string;
  days: number[];
  hour: string;
  walk: number;
  place: string;
  provider: string;
  /** מחיר המפעיל, אם שונה מהקטלוג */
  price?: number;
  opened: number;
  /** סיכוי לביטול מפגש מצד המפעיל */
  cancelP: number;
  taken: number;
  /** קיבולת שסוכמה עם המפעיל, אם שונה מהתבנית */
  cap?: number;
  /** draft: ממתין לפתיחת שכונה. paused: הוקפא זמנית. closed: נסגר */
  status?: "draft" | "paused" | "closed";
  /** מאיזה יום לא פועל, כשהוקפא או נסגר */
  stopped?: number;
  /** מפגשים שהמפעיל ביטל מראש */
  off?: number[];
  /** שינוי מתאריך: מהיום הזה הקבוצה הוחלפה ב-next, וקודם לכן הייתה prev */
  until?: number;
  next?: string;
  prev?: string;
  /** שפות שמדברים בשירות, אם שונה משפת השכונה */
  langs?: string[];
}

export type EnrStatus = "active" | "wait" | "proposed" | "ended";
export type AttKind = "came" | "missed" | "cancelled" | "provider";

/** הבחירה בשירות: מי בחר, מה מהדברים שהאדם אמר הוביל לזה, ולפי איזו גרסת כללים */
export interface Pick {
  by: "self" | "comp" | "sys";
  g?: GoalId;
  b?: BarrierId;
  v: number;
  day: number;
  /** המלווה בחרה שירות שהכללים לא המליצו עליו. נשמר למה */
  over?: OverId;
}
export type OverId = "asked" | "knows" | "again" | "try";
export type NopeId = "time" | "far" | "hard" | "people" | "dull";
/** איך היה: 0 לא טוב, 1 בסדר, 2 טוב */
export type Felt = 0 | 1 | 2;
export type CaseId = "complaint" | "fall" | "harm" | "missing";
export type CaseEnd = "prov" | "moved" | "care" | "up";
/** תלונה או אירוע חריג. בלי טקסט חופשי, כדי שלא יישמר מידע רפואי */
export interface Case {
  id: string;
  nb: string;
  k: CaseId;
  day: number;
  by: Role;
  pid?: string;
  svc?: string;
  done?: number;
  res?: CaseEnd;
  who?: string;
}
/** מה נוח לאדם. לא חוסם, רק משנה את הסדר */
export interface Prefs {
  when?: "am" | "pm";
  small?: boolean;
}
export interface Enrollment {
  id: string;
  svc: string;
  start: number;
  status: EnrStatus;
  by: Role;
  end?: number;
  why?: string;
  /** נסגר לפני שהתחיל: המתנה או הצעה */
  never?: boolean;
  /** למה זה בסל: נשמר ברגע הבחירה, ולא מחושב מחדש אחר כך */
  sel?: Pick;
  att: [number, AttKind][];
  /** איך היה, לפי האדם */
  fb?: [number, Felt][];
  /** הוזמן ועוד לא סופק. נקודות ותשלום רק אחרי שהמפעיל אישר אספקה */
  order?: number;
  buddy?: string;
  escort?: number;
  reminder?: boolean;
  /** שירות שיוחלף כשהאזרח יאשר */
  replaces?: string;
  note?: string;
  /** שירות מוגבל בזמן: היום האחרון */
  until?: number;
  /** שינוי בקבוצה: was הוא ההרשמה הקודמת, ו-moved מסמן את ההיסטוריה שנשארה בקבוצה הישנה */
  was?: string;
  moved?: boolean;
}

export interface Barrier {
  id: BarrierId;
  since: number;
  solved?: number;
}

/** none: לא נאמר להימנע. ask: צריך לברר, ועד אז לא מציעים. ok: בורר, אפשר. no: בורר, לא מציעים */
export interface Limit {
  st: "none" | "ask" | "ok" | "no";
  day: number;
  by: string;
}
/** שינוי לאדם שכבר בתוכנית, מקובץ זכאות. רק מה שהשתנה */
export interface Update {
  ext: string;
  level?: number;
  first?: string;
  last?: string;
  phone?: string;
  lang?: string;
  mobility?: Mobility;
  alone?: boolean;
}
export interface Contact {
  name: string;
  rel: string;
  phone: string;
}
export interface Person {
  id: string;
  first: string;
  last: string;
  g: "m" | "f";
  age: number;
  level: 1 | 2 | 3;
  nb: string;
  comp: string;
  lang: string;
  mobility: Mobility;
  alone: boolean;
  morning: boolean;
  goals: GoalId[];
  barriers: Barrier[];
  channel: "app" | "phone";
  joined: number;
  lastContact: number;
  tries: number;
  enr: Enrollment[];
  /** תנועות בארנק: יום, נקודות, רישום */
  led: [number, number, string][];
  dismissed: Record<string, string>;
  callback?: number;
  /** פעילות גופנית: מה נענה בשאלת הבטיחות. בלי אבחנה ובלי טקסט חופשי */
  limit?: Limit;
  prefs?: Prefs;
  /** שיחה או ביקור שהמלווה קבעה */
  visit?: { day: number; k: "call" | "visit" };
  hospital?: number;
  /** אשפוזים שהסתיימו: מיום עד יום */
  stays?: [number, number][];
  snooze?: number;
  handled?: number;
  share: boolean;
  family?: { name: string; rel: string; on: boolean };
  /** מדידות: אותו שאלון בכניסה וכל שלושה חודשים. תשובה 0 עד 3 לכל שאלה */
  meas: Measure[];
  /** מזהה פנימי מקובץ הזכאות. לא מספר זהות */
  ext?: string;
  phone?: string;
  address?: string;
  /** איש קשר. לא קשור להרשאה של בן משפחה לפעול בשם האדם */
  contact?: Contact;
  /** היום שבו הטלפון עודכן ביד. קובץ זכאות לא דורס אותו */
  phoneSet?: number;
  assigned?: number;
  /** שירות שנסגר לאדם וצריך חלופה */
  lost?: { tpl: string; day: number };
  /** ימי הקשר של המלווה עם האדם */
  calls?: number[];
  /** רמת הליווי עכשיו. אין ערך: ליווי מלא */
  track?: Track;
  /** כל שינוי ברמת הליווי, וכל החלטה להישאר בה */
  care?: Care[];
  /** שלבי התפתחות שהמלווה אישרה */
  stages?: Stage[];
  /** שיוך למסלול הניסוי */
  route?: { id: RouteId; day: number };
  /** זמן ליווי: יום, סוג קשר, דקות */
  work?: [number, ContactK, number][];
  /** מתי נבחנה התוכנית במשותף */
  rev?: number;
  /** הנחה בהשתתפות העצמית, באחוזים מהמחיר */
  disc?: { pct: number; by: string; day: number };
  /** מה שתקציב הקהילה שילם במקום האדם: יום, סכום, רישום */
  sub?: [number, number, string][];
  /** נקודות על תרומה לקהילה */
  bonus?: [number, number, ContribId][];
  exit?: { day: number; why: ExitId };
}
export interface Track {
  k: "light" | "pause";
  from: number;
  until?: number;
}
export type CareK = "full" | Track["k"];
export interface Care {
  day: number;
  k: CareK;
  why: string;
  by: string;
}
export type StageN = 1 | 2 | 3 | 4;
export interface Stage {
  day: number;
  n: StageN;
  /** מה המערכת הציעה באותו יום */
  sug: StageN;
  by: string;
  /** מוביל או מתנדב. תגית, לא שלב */
  lead?: boolean;
  note?: string;
}
export type RouteId = "full" | "step";
export type ContactK = "call" | "visit" | "meet" | "coord";
export type ExitId = "level" | "moved" | "died" | "asked";
export type ContribId = "led" | "org" | "cook" | "vol";
/** בקשה שעולה במדרג הסמכויות */
export interface Req {
  id: string;
  pid: string;
  nb: string;
  k: "disc" | "track" | "appeal";
  pct?: number;
  to?: Track["k"];
  why: string;
  day: number;
  /** מי מוסמך להחליט */
  at: "mgr" | "hq";
  st: "open" | "ok" | "no";
  done?: number;
}
/** הצעה של ספק או יוזמה מהשטח */
export interface Sug {
  id: string;
  nb: string;
  by: string;
  name: string;
  /** סוג השירות בקטלוג, או new לסוג שעוד לא קיים */
  tpl: string;
  note: string;
  day: number;
  st: "open" | "committee" | "ok" | "no";
  why?: string;
}
/** פרמטרים של מדיניות. ערך null: עוד לא הוכרע, והכלל לא פעיל עד שנקבע */
export interface Policy {
  /** מתי אפשר לעבור לליווי מצומצם, בימים מההצטרפות */
  lightAfter: number;
  /** כל כמה ימים מתקשרים בליווי מצומצם */
  lightEvery: number;
  /** מה ברירת המחדל אחרי חצי שנה. null: עוד לא הוכרע, ובוחרים יחד */
  halfTo: "full" | "light" | null;
  /** שימוש שמתחתיו חוזרים לליווי מלא. null: הדגל האדום */
  backUse: number | null;
  /** איזה חלק מהמצטרפים משויך למסלול המדורג. null: אין ניסוי */
  stepShare: number | null;
  /** כל כמה ימים מעדכנים שלב. null: בלי תזכורת */
  stageEvery: number | null;
  /** הגעות בשבוע שנחשבות שגרה, וכמה שבועות עד שלב 4. משמשים רק להצעה */
  stageReg: number;
  stageWeeks: number;
  /** הערכת מצב יזומה ברמה 3, אחרי כמה ימים */
  reviewL3: number;
  /** בחינה משותפת למי שכמעט לא משתתף, אחרי כמה ימים */
  reviewAfter: number | null;
  discComp: number | null;
  discMgr: number | null;
  discShare: number | null;
  meal12: number | null;
  meal3: number | null;
  mealWeeks: number | null;
  contrib: number | null;
  contribCap: number | null;
  rollover: number | null;
  w3: number | null;
  lightW: number | null;
  realize: number | null;
  retain: number | null;
  gate: number | null;
  sugDays: number | null;
}

export interface Measure {
  day: number;
  by: string;
  a: number[];
  /** שביעות רצון, נשאלת רק במדידה חוזרת */
  sat?: number;
}

export interface Companion {
  id: string;
  name: string;
  nb: string;
  from?: number;
  /** היעדרות: עד היום הזה הפניות עוברות למלווה המחליפה */
  away?: { until: number; cover: string };
}

export interface Neighborhood {
  id: string;
  name: string;
  /** הרשות המקומית. רצפת השירותים והמפעילים נבדקת ברמת הרשות */
  auth?: string;
  n: number;
  lang: string;
  /** בהקמה: לא נספרת בתמונת המצב ולא פתוחה לאזרחים */
  setup?: { opens: number; from: number; checks: Record<string, number> };
}

export type DocId = "agreement" | "insurance" | "staff" | "access" | "training";
export interface Provider {
  id: string;
  name: string;
  /** עד איזה יום המסמך בתוקף. אין ערך: חסר */
  docs: Partial<Record<DocId, number>>;
  /** תקופות ההסכם: מיום עד יום */
  terms?: [number, number][];
}
export interface Batch {
  day: number;
  nb: string;
  file: string;
  ok: number;
  bad: number;
}
/** זיכוי או חיוב שנוצר כשתוקן מפגש בחודש שכבר אושר */
export interface Adj {
  id: string;
  prov: string;
  /** חודש המקור */
  month: number;
  svc: string;
  day: number;
  sum: number;
  at: number;
  /** באיזה חודש נבלע */
  used?: number;
}
export interface Payment {
  /** מה שאושר לתשלום */
  sum: number;
  day: number;
  by: string;
  /** מי רשם את תשובת הכספים */
  refBy?: string;
  /** מה שנשמר ברגע האישור. אין בחשבונות שאושרו לפני כן */
  base?: number;
  relief?: number;
  excluded?: number;
  outside?: { svc: string; day: number; sum: number }[];
  adj?: Adj[];
  lines?: { svc: string; came: number; missed: number; sum: number; days: { day: number; came: number; sum: number }[] }[];
  /** מפגשים שהיו מעוכבים בבדיקה ברגע האישור, ולא נכנסו לחשבון */
  held?: { svc: string; day: number; sum: number }[];
  /** תשובת מערכת הכספים: שולם עם אסמכתה, או חזר */
  st?: "paid" | "failed";
  ref?: string;
}
/** התפעול: מה שלא שייך לאדם אחד */
/** מפגש שדווח: כמה היו בחדר, מי הגיע, וכל שינוי */
export interface Session {
  svc: string;
  day: number;
  /** כמה אנשים היו בחדר, כולל אורחים */
  n: number;
  /** מזהי ההרשמה של מי שהגיעו */
  came: string[];
  guests: number;
  rev: number;
  by: string;
  at: number;
  /** נקודות למפגש ביום הדיווח. תיקון מחייב לפיהן */
  price: number;
  /** כמה ירד על כל הגעה: מהאדם, ומתקציב הקהילה */
  charged: Record<string, [number, number]>;
  log: { rev: number; by: string; at: number; n: number; came: number; guests: number; why?: string }[];
}
/** בקשת המפעיל לתקן מפגש שכבר ננעל. rev: הגרסה שעליה נשענה, או -1 כשלא דווח */
export interface FixAsk {
  id: string;
  svc: string;
  day: number;
  n: number;
  came: string[];
  guests: number;
  why: string;
  by: string;
  at: number;
  rev: number;
  st: "open" | "ok" | "no";
  answer?: string;
  done?: number;
  doneBy?: string;
}
/** תשובה לשאלת אימות על הגעה אחת */
export interface Check {
  svc: string;
  day: number;
  pid: string;
  eid: string;
  /** false: לפי מי שנשאל, האדם לא היה */
  came: boolean;
  by: string;
  at: number;
  /** ההכרעה באי התאמה: ההגעה נשארת, או מוסרת */
  res?: "stands" | "removed";
  resBy?: string;
  why?: string;
}
export interface Ops {
  /** תשובות אימות, לפי "קבוצה|יום|הרשמה" */
  ver?: Record<string, Check>;
  /** רשומות מפגש, לפי "קבוצה|יום" */
  ses?: Record<string, Session>;
  asks?: FixAsk[];
  adj?: Adj[];
  prov: Provider[];
  /** אישורי תשלום: "חודש|מפעיל" */
  pay: Record<string, Payment>;
  /** בתצוגה של מי שלא מאשר תשלומים: אישורי התשלום לא נשלחו */
  noPay?: boolean;
  batches: Batch[];
  /** תזכורות שנשלחו: מפתח המשימה ויום השליחה */
  nag: Record<string, number>;
  cases?: Case[];
  req?: Req[];
  sug?: Sug[];
  /** הוצאות מתקציב הקהילה */
  comm?: { day: number; nb: string; sum: number; what: string; by: string }[];
  /** מלוות שסיימו, למדד השימור */
  left?: { name: string; nb: string; from: number; day: number }[];
}
/** שורה תקינה מקובץ זכאות */
export interface Intake {
  ext: string;
  first: string;
  last: string;
  g: "m" | "f";
  age: number;
  level: 1 | 2 | 3;
  lang: string;
  phone: string;
  alone: boolean;
  mobility: Mobility;
}

export interface LogRow {
  day: number;
  role: Role | "system";
  who: string;
  text: string;
  pid?: string;
  /** מה קרה בעקבות זה, למי שקורא את היומן */
  kind: "act" | "event" | "view" | "decision";
}

export interface Rules {
  redFlag: number;
  target: number;
  caseload: number;
  sla: number;
  weights: { prevention: number; motivation: number; fit: number; social: number; proximity: number };
  /** ההתאמה משתמשת בנתוני ההתמדה לפי חסם */
  learn: boolean;
  policy: Policy;
  version: number;
  /** סוכנים כבויים. אין שדה: הכול פועל */
  off?: AgentId[];
  /** הערכים של גרסאות קודמות. נשמר במערכת, ולא נשלח מהדפדפן */
  past?: RulesPast[];
}
export type NagDid = "check" | "talk" | "grow";
export type AgentId = "map" | "update" | "match" | "motivate" | "measure";
export interface RulesPast {
  version: number;
  /** מתי הוחלפה, ומה השתנה אז */
  day: number;
  label: string;
  rules: Omit<Rules, "version" | "past">;
}

export interface Decision {
  id: string;
  key: string;
  day: number;
  title: string;
  owner: string;
  check: number;
  before: number;
  metric: "wait" | "caseload" | "cancel" | "learn";
  nb?: string;
  tpl?: string;
  choice: string;
}

export interface World {
  /** סוגי שירות שנקלטו מקובץ */
  catalog?: Template[];
  day: number;
  nbs: Neighborhood[];
  comps: Companion[];
  services: Service[];
  people: Person[];
  /** מי שיצא מהתוכנית. נשמר לתשלום, לדוחות ולמחקר */
  past?: Person[];
  log: LogRow[];
  rules: Rules;
  decisions: Decision[];
  /** בקשות לשירות שאין בשכונה: שכונה|תבנית */
  asked: Record<string, number>;
  /** תוצאות מפגשים אתמול, לסיכום היומי */
  last: { day: number; sessions: number; came: number; points: number; notes: string[] } | null;
  seq: number;
  ops: Ops;
  /** שמות המשתמשים שמדווחים ומאשרים. מצורפים למה שנשלח למסך, ואינם חלק מהנתונים */
  staff?: Record<string, string>;
  /** מצב ייצור: הזמן מתקדם בלי סימולציה, וכל נוכחות ומדידה מגיעות מאנשים */
  real?: boolean;
  /** בשרת בלבד: תוצאות שחושבו שם, כדי שהמסך יקבל סיכומים ולא תיקים */
  agg?: Record<string, unknown>;
  /** בשרת בלבד: מי שהסכים ללוות אחרים, לפי שירות */
  pals?: Record<string, { id: string; name: string; weeks: number }[]>;
}

export type Action =
  | { t: "tick"; days: number }
  | { t: "enroll"; pid: string; svc: string; role: Role; rec?: boolean; over?: OverId }
  | { t: "limit"; pid: string; st: "none" | "ask" | "ok" | "no" }
  | { t: "leave"; pid: string; eid: string; role: Role; why?: NopeId }
  | { t: "cancel"; pid: string; eid: string; day: number; role: Role }
  | { t: "answer"; pid: string; eid: string; yes: boolean; why?: NopeId }
  | { t: "swap"; pid: string; eid: string; svc: string; why?: NopeId; role: Role; over?: OverId }
  | { t: "prefs"; pid: string; prefs: Prefs; role: Role }
  | { t: "felt"; pid: string; eid: string; day: number; v: Felt; bad?: boolean; why?: NopeId }
  | { t: "book"; pid: string; day: number; k: "call" | "visit" }
  | { t: "case"; nb: string; k: CaseId; role: Role; pid?: string; svc?: string }
  | { t: "caseset"; id: string; res: CaseEnd }
  | { t: "deliver"; pid: string; eid: string; role: Role }
  | { t: "svcoff"; svc: string; day: number; role: Role }
  | { t: "callback"; pid: string }
  | { t: "goals"; pid: string; goals: GoalId[]; barriers: BarrierId[]; role: Role; call?: boolean }
  | { t: "family"; pid: string; on: boolean }
  | { t: "noanswer"; pid: string }
  | { t: "talk"; pid: string; note: string; barriers: BarrierId[]; fixes: Fix[]; consent: "app" | "voice" }
  | { t: "dismiss"; pid: string; tpl: string; why: string }
  | { t: "asked"; pid: string; tpl: string }
  | { t: "propose"; pid: string; svc: string; over?: OverId; eid?: string }
  | { t: "measure"; pid: string; a: number[]; sat?: number }
  | { t: "review"; pid: string; res: "adapt" | "light" | "pause"; why: string }
  | { t: "track"; pid: string; k: "full" | "light"; why?: string }
  | { t: "stage"; pid: string; n: StageN; lead?: boolean; note?: string }
  | { t: "spent"; pid: string; k: ContactK; min: number }
  | { t: "exit"; pid: string; why: ExitId }
  | { t: "disc"; pid: string; pct: number; why: string }
  | { t: "appeal"; pid: string; why: string; role: Role }
  | { t: "meal"; pid: string; why: string }
  | { t: "contrib"; pid: string; what: ContribId }
  | { t: "suggest"; nb: string; name: string; tpl: string; note: string; role?: "provider" }
  | { t: "welcome"; pid: string; goals: GoalId[]; barriers: BarrierId[]; a: number[]; channel: "app" | "phone"; avoid?: boolean; prefs?: Prefs }
  | { t: "roll"; svc: string; came: string[]; day?: number }
  | { t: "report"; svc: string; day: number; n: number; came: string[]; guests: number; why?: string }
  | { t: "fix"; svc: string; day: number; rev: number; n: number; came: string[]; guests: number; why: string }
  | { t: "fixask"; svc: string; day: number; n: number; came: string[]; guests: number; why: string }
  | { t: "fixset"; id: string; ok: boolean; why: string }
  | { t: "guest"; svc: string; day: number; pid: string }
  | { t: "decide"; key: string; choice: string }
  | { t: "rules"; rules: Partial<Rules>; label: string }
  | { t: "view"; pid: string }
  | { t: "catalog"; rows: CatalogRow[] }
  | { t: "edit"; pid: string; phone?: string; address?: string; contact?: Contact; lang?: string }
  // תפעול
  | { t: "import"; nb: string; file: string; rows: Intake[]; bad: number; upd?: Update[] }
  | { t: "reqset"; id: string; ok: boolean }
  | { t: "sugset"; id: string; res: "ok" | "no" | "committee"; why: string }
  | { t: "comm"; nb: string; sum: number; what: string }
  | { t: "compend"; comp: string }
  | { t: "payref"; month: number; prov: string; ok: boolean; ref: string }
  | { t: "verify"; pid: string; eid: string; svc: string; day: number; came: boolean }
  | { t: "verifyset"; pid: string; eid: string; svc: string; day: number; res: "stands" | "removed"; why: string }
  | { t: "approve"; month: number; prov: string; sum: number }
  | { t: "transfer"; month: number; prov: string; ok: boolean; ref: string }
  | { t: "assign"; moves: [pid: string, comp: string][] }
  | { t: "compadd"; nb: string; name: string }
  | { t: "away"; comp: string; until: number; cover: string }
  | { t: "back"; comp: string }
  | { t: "prov"; name: string }
  | { t: "provdoc"; id: string; doc: DocId; until: number | null }
  | { t: "svcadd"; nb: string; tpl: string; provider: string; days: number[]; hour: string; place: string; walk: number; cap: number; start: number; price?: number }
  | { t: "svcset"; id: string; status?: "open" | "paused" | "closed"; cap?: number }
  | { t: "svcmove"; id: string; from: number; hour: string; place: string; provider: string; price?: number }
  | { t: "hospital"; pid: string; on: boolean }
  /** did: פעולה פנימית של ניהול ספקים. בלי ערך זו תזכורת שנשלחת לספק */
  | { t: "nag"; key: string; who: string; text: string; did?: NagDid }
  | { t: "pay"; month: number; prov: string; sum: number }
  | { t: "nbadd"; name: string; n: number; opens: number; lang: string; copy?: string; auth?: string }
  | { t: "nbcheck"; nb: string; k: string; on: boolean }
  | { t: "nbopen"; nb: string };

export type Fix =
  | { k: "buddy"; svc: string; buddy: string }
  | { k: "escort"; svc: string }
  | { k: "remind"; svc: string }
  | { k: "swap"; eid: string; svc: string }
  | { k: "add"; svc: string }
  | { k: "refer"; to: string };
