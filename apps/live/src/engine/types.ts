// המודל של סביבת העבודה. כל האנשים, המפעילים והכתובות בדויים.

export type Role = "citizen" | "companion" | "state" | "provider";
export type Cat = "belonging" | "health_function" | "resilience" | "digital" | "prevention_products";
export type GoalId = "people" | "move" | "family" | "learn" | "create" | "give" | "calm";
export type BarrierId = "alone" | "fall" | "digital" | "hours" | "far" | "shy" | "mood";
export type Kind = "group" | "small" | "single" | "home" | "remote" | "product";
export type Mobility = "walk" | "walker" | "home";
export type Tier = "core" | "classes";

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
}

export interface Service {
  id: string;
  tpl: string;
  nb: string;
  days: number[];
  hour: string;
  walk: number;
  place: string;
  provider: string;
  opened: number;
  /** סיכוי לביטול מפגש מצד המפעיל */
  cancelP: number;
  taken: number;
}

export type EnrStatus = "active" | "wait" | "proposed" | "ended";
export type AttKind = "came" | "missed" | "cancelled" | "provider";

export interface Enrollment {
  id: string;
  svc: string;
  start: number;
  status: EnrStatus;
  by: Role;
  end?: number;
  why?: string;
  att: [number, AttKind][];
  buddy?: string;
  escort?: number;
  reminder?: boolean;
  /** שירות שיוחלף כשהאזרח יאשר */
  replaces?: string;
  note?: string;
}

export interface Barrier {
  id: BarrierId;
  since: number;
  solved?: number;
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
  hospital?: number;
  snooze?: number;
  handled?: number;
  share: boolean;
  family?: { name: string; rel: string; on: boolean };
  /** מדידות: אותו שאלון בכניסה וכל שלושה חודשים. תשובה 0 עד 3 לכל שאלה */
  meas: Measure[];
}

export interface Measure {
  day: number;
  by: string;
  a: number[];
}

export interface Companion {
  id: string;
  name: string;
  nb: string;
}

export interface Neighborhood {
  id: string;
  name: string;
  n: number;
  lang: string;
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
  version: number;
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
  day: number;
  nbs: Neighborhood[];
  comps: Companion[];
  services: Service[];
  people: Person[];
  log: LogRow[];
  rules: Rules;
  decisions: Decision[];
  /** בקשות לשירות שאין בשכונה: שכונה|תבנית */
  asked: Record<string, number>;
  /** תוצאות מפגשים אתמול, לסיכום היומי */
  last: { day: number; sessions: number; came: number; points: number; notes: string[] } | null;
  seq: number;
  /** פעיל רק במסלול המודרך: חיים מגיע לכל מה שאין בו קושי פתוח */
  guided?: boolean;
}

export type Action =
  | { t: "tick"; days: number }
  | { t: "enroll"; pid: string; svc: string; role: Role }
  | { t: "leave"; pid: string; eid: string; role: Role }
  | { t: "cancel"; pid: string; eid: string; day: number; role: Role }
  | { t: "answer"; pid: string; eid: string; yes: boolean }
  | { t: "callback"; pid: string }
  | { t: "goals"; pid: string; goals: GoalId[]; barriers: BarrierId[]; role: Role; call?: boolean }
  | { t: "family"; pid: string; on: boolean }
  | { t: "noanswer"; pid: string }
  | { t: "talk"; pid: string; note: string; barriers: BarrierId[]; fixes: Fix[]; consent: "app" | "voice" }
  | { t: "dismiss"; pid: string; tpl: string; why: string }
  | { t: "asked"; pid: string; tpl: string }
  | { t: "propose"; pid: string; svc: string }
  | { t: "measure"; pid: string; a: number[] }
  | { t: "roll"; svc: string; came: string[] }
  | { t: "decide"; key: string; choice: string }
  | { t: "rules"; rules: Partial<Rules>; label: string }
  | { t: "view"; pid: string }
  /** מסלול מודרך: חיים מתחיל מאפס, נתקל בקושי, ובסוף חוזרים לסימולציה הרגילה */
  | { t: "guide"; k: "start" | "slip" | "end" };

export type Fix =
  | { k: "buddy"; svc: string; buddy: string }
  | { k: "escort"; svc: string }
  | { k: "remind"; svc: string }
  | { k: "swap"; eid: string; svc: string }
  | { k: "add"; svc: string }
  | { k: "refer"; to: string };
