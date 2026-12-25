import seed from "../../core/seed/seed_data_catalog_v0.4.json";
import type { BarrierId, Cat, GoalId, Neighborhood, Rules, Template, AgentId } from "./types";

const s = seed.settings;
/** הערכים מהקטלוג המשותף של הפרויקט (packages/core/seed), לא מועתקים ביד. */
export const WALLET = s.personal_wallet;
export const COST = { wallet: s.personal_wallet, companion: s.companion, community: s.community, overhead: s.overhead, total: s.total };
export const SMALL = s.small_cell_threshold;
export const FLOOR = s.core_floor;
export const COPAY: Record<string, number> = { core: s.copay_tiers.core_and_prevention, classes: s.copay_tiers.classes, qol: s.copay_tiers.qol };
/** תקרת איכות חיים בחודש, מתוך הסל */
export const QOL_CAP = s.qol_cap_month;
/** חלק הסל הרבעוני שאפשר להוציא על מוצרים */
export const PRODUCT_CAP = Math.round(s.products_quarterly_cap_share.value * s.personal_wallet * 3);
export const OUTLIER = s.price_outlier_threshold;
export const REF_MIN = s.reference_price_min_samples;
/** שאלות הכניסה לסל לכל הצעה חדשה */
export const ENTRY: string[] = seed.entry_test.map((x) => x.question);
export const FIRST_DAYS = 14;

export const DEFAULT_RULES: Rules = {
  redFlag: s.red_flag_avg,
  target: s.utilization_target,
  caseload: 80,
  sla: 2,
  weights: {
    prevention: s.matching_weights.prevention * 100,
    motivation: s.matching_weights.motivation * 100,
    fit: s.matching_weights.profileFit * 100,
    social: s.matching_weights.socialProof * 100,
    proximity: s.matching_weights.proximity * 100,
  },
  learn: false,
  // null: עוד לא הוכרע. הערכים נקבעים במסך הכללים, ועד אז הכלל לא פעיל וכל בקשה עולה לרמה הארצית
  policy: { lightAfter: 180, lightEvery: 90, halfTo: null, backUse: null, stepShare: null, stageEvery: null, stageReg: 1, stageWeeks: 12, reviewL3: 90, reviewAfter: null, discComp: null, discMgr: null, discShare: null, meal12: null, meal3: null, mealWeeks: null, contrib: null, contribCap: null, rollover: null, w3: null, lightW: null, realize: null, retain: null, gate: null, sugDays: null },
  version: 1,
};

export const CATS: Record<Cat, { name: string; short: string; c: string; bg: string }> = {
  belonging: { name: "שייכות חברתית", short: "שייכות", c: "#8A4B0F", bg: "#FBEEDC" },
  health_function: { name: "בריאות ותפקוד", short: "בריאות", c: "#1D6B45", bg: "#E1F2E8" },
  resilience: { name: "חוסן", short: "חוסן", c: "#6B3FA0", bg: "#EFE7F8" },
  digital: { name: "אוריינות דיגיטלית", short: "דיגיטל", c: "#0F5E86", bg: "#DFF0F8" },
  prevention_products: { name: "מוצרי מניעה ובטיחות", short: "מוצרים", c: "#8C2F39", bg: "#FAE6E8" },
  qol: { name: "איכות חיים", short: "איכות חיים", c: "#7A3E00", bg: "#FFF1D6" },
};
/** קטגוריות הליבה בלבד */
export const CAT_IDS = (Object.keys(CATS) as Cat[]).filter((c) => c !== "qol");

export const GOALS: Record<GoalId, { self: string; about: string; icon: string }> = {
  people: { self: "לפגוש אנשים", about: "לפגוש אנשים", icon: "Users" },
  move: { self: "לזוז בביטחון", about: "לזוז בביטחון", icon: "Footprints" },
  family: { self: "קשר עם המשפחה", about: "קשר עם המשפחה", icon: "Video" },
  learn: { self: "ללמוד משהו חדש", about: "ללמוד משהו חדש", icon: "BookOpen" },
  create: { self: "לשיר וליצור", about: "לשיר וליצור", icon: "Palette" },
  give: { self: "לעזור לאחרים", about: "לעזור לאחרים", icon: "HandHeart" },
  calm: { self: "שיהיה עם מי לדבר", about: "שיהיה עם מי לדבר", icon: "MessageCircle" },
};
export const AGENT_IDS: AgentId[] = ["map", "update", "match", "motivate", "measure"];
export const GOAL_IDS = Object.keys(GOALS) as GoalId[];

export const BARRIERS: Record<BarrierId, { self: string; about: string; words: string[] }> = {
  alone: { self: "לא נעים לי לצאת לבד", about: "לא יוצא לבד", words: ["לבד", "אין עם מי", "מי ילך איתי", "חבר שילך"] },
  fall: { self: "מפחיד אותי ליפול", about: "חשש מנפילה", words: ["ליפול", "נפל", "נפילה", "מדרגות", "סחרחור", "יציב", "שיווי"] },
  digital: { self: "קשה לי עם הטלפון", about: "קושי עם הטלפון", words: ["טלפון", "אפליקציה", "נייד", "מסך", "הודעות", "שכח", "לא זכר"] },
  hours: { self: "השעות לא מתאימות", about: "השעה לא מתאימה", words: ["מוקדם", "מאוחר", "שעה", "שעות", "בבוקר", "מטפלת מגיעה"] },
  far: { self: "זה רחוק לי", about: "רחוק מהבית", words: ["רחוק", "הליכה ארוכה", "עלייה", "מרחק"] },
  shy: { self: "קשה לי להיכנס לקבוצה חדשה", about: "קשה להיכנס לקבוצה", words: ["לא מכיר", "ביישן", "קבוצה גדולה", "רועש", "זר", "כולם כבר מכירים"] },
  mood: { self: "אין לי כוח בתקופה הזאת", about: "תקופה קשה, אין כוח", words: ["אין כוח", "אין לי כוח", "עצוב", "מתגעגע", "לא בא לי", "קשה לי לקום", "עייף"] },
};
export const BARRIER_IDS = Object.keys(BARRIERS) as BarrierId[];

export const TPL: Template[] = [
  { key: "club", name: "מועדון חברתי שכונתי", short: "מועדון", cat: "belonging", kind: "group", tier: "core", desc: "קפה, שיחה ופעילות עם אנשים מהשכונה, באותם ימים בכל שבוע.", price: 20, goals: ["people", "calm"], hard: ["alone", "shy", "far"], helps: [], walker: true, prev: 0.7, img: "club", cap: 60 },
  { key: "games", name: "שולחן משחקים", short: "משחקים", cat: "belonging", kind: "small", tier: "core", desc: "שש-בש, שחמט וכדורגל שולחן. באים, משחקים ונשארים לדבר.", price: 16, goals: ["people"], hard: ["far", "hours"], helps: ["shy"], walker: true, prev: 0.55, img: "games", cap: 20 },
  { key: "choir", name: "מקהלה", short: "מקהלה", cat: "belonging", kind: "group", tier: "classes", desc: "שרים יחד פעם בשבוע עם מנצחת. לא צריך ניסיון.", price: 35, goals: ["create", "people"], hard: ["alone", "hours", "shy"], helps: [], walker: true, prev: 0.6, img: "choir", cap: 40 },
  { key: "art", name: "ציור ויצירה", short: "ציור", cat: "belonging", kind: "small", tier: "classes", desc: "צבעי מים וקרמיקה בקבוצה קטנה. החומרים כלולים.", price: 40, goals: ["create", "learn"], hard: ["far"], helps: ["shy"], walker: true, prev: 0.55, img: "art", cap: 16 },
  { key: "gym", name: "התעמלות מותאמת", short: "התעמלות", cat: "health_function", kind: "group", tier: "core", desc: "חיזוק שרירים ותנועה עם מדריכה מוסמכת לגיל השלישי.", price: 30, goals: ["move", "people"], hard: ["alone", "fall", "shy"], helps: [], walker: false, prev: 0.9, img: "gym", cap: 40 },
  { key: "chair", name: "התעמלות בישיבה", short: "התעמלות בישיבה", cat: "health_function", kind: "small", tier: "core", desc: "אותם תרגילים, על כיסא יציב, בקבוצה קטנה.", price: 32, goals: ["move", "people"], hard: ["alone"], helps: ["fall", "shy"], walker: true, prev: 0.85, img: "balance", cap: 14 },
  { key: "balance", name: "שיווי משקל ומניעת נפילות", short: "שיווי משקל", cat: "health_function", kind: "small", tier: "core", desc: "תרגול הליכה, קימה ושיווי משקל עם פיזיותרפיסטית.", price: 38, goals: ["move"], hard: ["alone"], helps: ["fall"], walker: true, prev: 1, img: "balance", cap: 14 },
  { key: "walk", name: "קבוצת הליכה", short: "הליכה", cat: "health_function", kind: "group", tier: "core", desc: "חצי שעה בקצב נוח בפארק, ועוד רבע שעה על הספסל.", price: 12, goals: ["move", "people"], hard: ["fall", "alone"], helps: [], walker: false, prev: 0.75, img: "walk", cap: 35 },
  { key: "memory", name: "אימון זיכרון", short: "זיכרון", cat: "health_function", kind: "small", tier: "core", desc: "משחקי חשיבה וזיכרון בקבוצה קטנה עם מנחה.", price: 30, goals: ["learn"], hard: ["far", "hours"], helps: [], walker: true, prev: 0.85, img: "games", cap: 22 },
  { key: "talkgrp", name: "קבוצת שיח", short: "קבוצת שיח", cat: "resilience", kind: "small", tier: "core", desc: "שמונה אנשים ומנחה מקצועית. מדברים על מה שבאמת קורה.", price: 28, goals: ["calm", "people"], hard: ["hours"], helps: ["mood", "shy"], walker: true, prev: 0.75, img: "club", cap: 12 },
  { key: "give", name: "התנדבות באריזת מזון", short: "התנדבות", cat: "resilience", kind: "group", tier: "core", desc: "שעתיים בשבוע של עזרה למשפחות בשכונה, בישיבה או בעמידה.", price: 10, goals: ["give", "people"], hard: ["alone", "far"], helps: ["mood"], walker: true, prev: 0.6, img: "give", cap: 45 },
  { key: "talk", name: "שיחה אישית עם מטפלת", short: "שיחה אישית", cat: "resilience", kind: "single", tier: "core", desc: "שיחה של ארבעים דקות, אצלה או בטלפון.", price: 65, goals: ["calm"], hard: [], helps: ["mood"], walker: true, prev: 0.8, img: "home", cap: 25 },
  { key: "phone1", name: "הדרכת טלפון בבית", short: "הדרכת טלפון", cat: "digital", kind: "home", tier: "core", desc: "מדריכה מגיעה הביתה ומלמדת שיחות וידאו, תמונות והודעות.", price: 45, goals: ["family", "learn"], hard: [], helps: ["digital"], walker: true, prev: 0.6, img: "phone", cap: 38 },
  { key: "phoneg", name: "סדנת סמארטפון", short: "סדנת סמארטפון", cat: "digital", kind: "small", tier: "core", desc: "לומדים בקבוצה קטנה, כל אחד על הטלפון שלו.", price: 22, goals: ["learn", "family"], hard: ["far"], helps: ["digital"], walker: true, prev: 0.5, img: "phone", cap: 20 },
  { key: "support", name: "עזרה טכנית בטלפון", short: "עזרה טכנית", cat: "digital", kind: "remote", tier: "core", desc: "שיחה שבועית קבועה עם מישהו סבלני שעוזר עם המכשיר.", price: 15, goals: ["family"], hard: [], helps: ["digital"], walker: true, prev: 0.4, img: "home", cap: 75 },
  { key: "bars", name: "מאחזים ותאורה בבית", short: "מאחזים בבית", cat: "prevention_products", kind: "product", tier: "core", desc: "ביקור אחד: מאחז במקלחת, תאורת לילה ומשטח נגד החלקה.", price: 180, goals: ["move"], hard: [], helps: ["fall"], walker: true, prev: 0.9, img: "home", cap: 999 },
  { key: "watch", name: "לחצן חירום על היד", short: "לחצן חירום", cat: "prevention_products", kind: "product", tier: "core", desc: "לחיצה אחת מחברת למוקד אנושי, בבית ובחוץ.", price: 140, goals: ["move", "family"], hard: [], helps: ["fall"], walker: true, prev: 0.7, img: "phone", cap: 999 },
  { key: "aids", name: "עזרי ראייה ושמיעה", short: "עזרי ראייה ושמיעה", cat: "prevention_products", kind: "product", tier: "core", desc: "זכוכית מגדלת מוארת, מגבר לטלפון או לטלוויזיה, לפי הצורך.", price: 120, goals: ["family", "learn"], hard: [], helps: ["digital"], walker: true, prev: 0.6, img: "phone", cap: 999 },
  { key: "meal", name: "ארוחה חמה הביתה", short: "ארוחה חמה", cat: "health_function", kind: "home", tier: "core", gated: true, desc: "ארוחה חמה שלוש פעמים בשבוע, לתקופה מוגבלת.", price: 25, goals: ["calm"], hard: [], helps: [], walker: true, prev: 0.6, img: "home", cap: 999 },
  { key: "cafe", name: "שובר זוגי לבית קפה", short: "בית קפה", cat: "qol", kind: "product", tier: "qol", every: 60, desc: "קפה ומאפה לשניים בבית קפה בשכונה.", price: 50, goals: ["people"], hard: [], helps: [], walker: true, prev: 0.3, img: "club", cap: 999 },
  { key: "groom", name: "טיפוח ותספורת", short: "טיפוח", cat: "qol", kind: "product", tier: "qol", every: 30, desc: "תספורת או מניקור, גם בבית.", price: 100, goals: ["calm"], hard: [], helps: [], walker: true, prev: 0.3, img: "home", cap: 999 },
  { key: "flowers", name: "זר ליום הולדת", short: "זר ליום הולדת", cat: "qol", kind: "product", tier: "qol", every: 330, desc: "זר פרחים בחודש יום ההולדת.", price: 60, goals: ["family"], hard: [], helps: [], walker: true, prev: 0.2, img: "give", cap: 999 },
];
/** מה שמוצע לכולם ונספר ברצפה: בלי איכות חיים ובלי שירותים באישור */
export const BASE = (t: Template) => t.cat !== "qol" && !t.gated;
/** פעילות שמאמצת את הגוף. לא מוצעת כל עוד יש בירור פתוח */
export const BODY = new Set(["gym", "chair", "balance", "walk"]);
export const isBody = (t: Template) => BODY.has(t.key) || !!t.body;
export const T: Record<string, Template> = Object.fromEntries(TPL.map((t) => [t.key, t]));

/** לוח השירותים לכל שכונה: תבנית, ימים, שעה, דקות הליכה, מקום. מה שלא כתוב, חסר בשכונה. */
type Row = [string, number[], string, number, string];
/** שאלון אחיד לכל המשתתפים ולכל השכונות. תשובות מהנמוך לגבוה, 0 עד 3. */
export const ASK: { id: string; q: string; name: string; more: string; o: [string, string, string, string] }[] = [
  { id: "out", name: "יציאה מהבית", q: "כמה ימים יצאת מהבית בשבוע האחרון?", more: "יוצאים יותר מהבית", o: ["0 עד 1", "2 עד 3", "4 עד 5", "6 עד 7"] },
  { id: "people", name: "מפגש עם אנשים", q: "עם כמה אנשים מחוץ לבית נפגשת השבוע?", more: "נפגשים עם יותר אנשים", o: ["אף אחד", "1 עד 2", "3 עד 5", "6 ומעלה"] },
  { id: "move", name: "פעילות גופנית", q: "כמה פעמים השבוע עשית פעילות גופנית של חצי שעה?", more: "עושים יותר פעילות גופנית", o: ["אף פעם", "פעם אחת", "פעמיים", "3 ומעלה"] },
  { id: "self", name: "תפקוד עצמאי", q: "כמה קשה לך להתלבש, להתקלח ולקום מהכיסא?", more: "התפקוד השתפר", o: ["לא יכול לבד", "קשה מאוד", "קצת קשה", "לא קשה"] },
  { id: "alone", name: "בדידות", q: "כמה הרגשת לבד בשבוע האחרון?", more: "מרגישים פחות לבד", o: ["כל הזמן", "הרבה", "לפעמים", "כמעט לא"] },
  { id: "choice", name: "בחירה ושליטה", q: "כמה אתם מחליטים בעצמכם מה תעשו בשבוע?", more: "מרגישים שהם בוחרים בעצמם", o: ["כמעט לא", "לפעמים", "לרוב", "תמיד"] },
];
export const SAT = { q: "כמה התוכנית טובה לך?", name: "שביעות רצון", o: ["בכלל לא", "קצת", "טובה", "טובה מאוד"] as const };
/** מדידה חוזרת אחרי שלושה חודשים, ואז בסוף כל שנה */
export const MEASURE_EVERY = 90;
