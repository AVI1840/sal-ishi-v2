import seed from "../../../../packages/core/seed/seed_data_catalog_v0.4.json";
import type { BarrierId, Cat, GoalId, Neighborhood, Rules, Template } from "./types";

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

export const NBS: Neighborhood[] = [
  { id: "pz", name: "פסגת זאב", auth: "ירושלים", n: 228, lang: "עברית" },
  { id: "tm", name: "תלפיות מזרח", auth: "ירושלים", n: 218, lang: "עברית" },
  { id: "bv", name: "בית וגן", auth: "ירושלים", n: 192, lang: "עברית" },
  { id: "bh", name: "בית חנינא", auth: "ירושלים", n: 212, lang: "ערבית" },
  { id: "rm", name: "רוממה", auth: "ירושלים", n: 150, lang: "עברית" },
];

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
export const T: Record<string, Template> = Object.fromEntries(TPL.map((t) => [t.key, t]));

/** לוח השירותים לכל שכונה: תבנית, ימים, שעה, דקות הליכה, מקום. מה שלא כתוב, חסר בשכונה. */
type Row = [string, number[], string, number, string];
const P = "המתנ\"ס, רחוב הגפן 12";
const L = "בית האבן, רחוב הדקל 3";
export const PLAN: Record<string, Row[]> = {
  pz: [
    ["club", [0, 3], "10:00", 5, P], ["club", [1, 4], "16:30", 9, L], ["games", [2], "16:00", 6, L], ["choir", [2], "17:30", 14, "בית הספר אלון"], ["art", [1], "10:30", 8, P],
    ["gym", [1, 4], "09:00", 5, "הפארק הקטן"], ["gym", [0, 3], "17:00", 11, P], ["chair", [0, 4], "11:15", 5, P], ["balance", [3], "11:30", 7, L], ["walk", [0, 2, 4], "08:00", 5, "הפארק הקטן"], ["memory", [2], "10:00", 9, P],
    ["talkgrp", [1], "12:00", 7, L], ["give", [1], "09:00", 10, "מחסן השכונה"], ["talk", [2, 3], "12:30", 8, L],
    ["phone1", [2], "13:00", 0, "אצלך בבית"], ["phoneg", [0], "12:30", 5, P], ["support", [3], "14:00", 0, "בטלפון"], ["bars", [], "", 0, "אצלך בבית"], ["watch", [], "", 0, "אצלך בבית"],
    ["aids", [], "", 0, "אצלך בבית"], ["meal", [0, 2, 4], "12:30", 0, "אצלך בבית"], ["cafe", [], "", 6, "קפה הפינה"], ["groom", [], "", 5, "במספרה או בבית"], ["flowers", [], "", 0, "אצלך בבית"],
  ],
  tm: [
    ["club", [0, 2], "10:00", 6, P], ["club", [3], "16:00", 10, L], ["games", [1], "16:00", 8, L], ["choir", [3], "17:00", 12, L], ["art", [4], "10:30", 9, P],
    ["gym", [0, 3], "09:00", 7, P], ["gym", [1, 4], "17:00", 9, P], ["chair", [1, 3], "11:00", 6, P], ["balance", [2], "11:30", 9, L], ["walk", [1, 4], "08:00", 5, "הטיילת"], ["memory", [4], "10:00", 10, L],
    ["talkgrp", [0], "12:00", 8, L], ["give", [2], "09:00", 9, "מחסן השכונה"], ["talk", [1, 3], "12:30", 10, L],
    ["phone1", [1], "13:00", 0, "אצלך בבית"], ["phoneg", [2], "12:30", 6, P], ["support", [4], "14:00", 0, "בטלפון"], ["bars", [], "", 0, "אצלך בבית"], ["watch", [], "", 0, "אצלך בבית"],
    ["aids", [], "", 0, "אצלך בבית"], ["meal", [0, 2, 4], "12:30", 0, "אצלך בבית"], ["cafe", [], "", 6, "קפה הפינה"], ["groom", [], "", 5, "במספרה או בבית"], ["flowers", [], "", 0, "אצלך בבית"],
  ],
  bv: [
    ["club", [0, 2], "10:30", 7, P], ["club", [1, 4], "11:00", 9, L], ["games", [3], "16:00", 9, L], ["art", [1], "10:30", 11, P],
    ["gym", [0, 3], "09:30", 10, P], ["gym", [1, 4], "10:00", 12, L], ["walk", [2, 4], "08:30", 6, "הגן הציבורי"], ["memory", [2], "11:00", 10, P],
    ["talkgrp", [3], "12:00", 9, L], ["give", [1], "09:30", 8, "מחסן השכונה"], ["talk", [0, 2], "12:30", 9, L],
    ["phone1", [2], "13:00", 0, "אצלך בבית"], ["phoneg", [0], "12:30", 8, P], ["support", [4], "14:00", 0, "בטלפון"], ["bars", [], "", 0, "אצלך בבית"], ["watch", [], "", 0, "אצלך בבית"],
    ["aids", [], "", 0, "אצלך בבית"], ["meal", [0, 2, 4], "12:30", 0, "אצלך בבית"], ["cafe", [], "", 6, "קפה הפינה"], ["groom", [], "", 5, "במספרה או בבית"], ["flowers", [], "", 0, "אצלך בבית"],
  ],
  bh: [
    ["club", [0, 3], "10:00", 6, P], ["club", [1, 4], "11:00", 8, L], ["games", [2], "16:00", 7, L], ["choir", [4], "16:30", 11, P], ["art", [2], "10:30", 9, P],
    ["gym", [1, 3], "09:00", 8, P], ["chair", [0, 2], "11:00", 7, P], ["chair", [1, 4], "12:00", 9, L], ["balance", [4], "11:30", 9, L], ["walk", [0, 2], "08:00", 6, "הטיילת"], ["memory", [3], "10:00", 9, P],
    ["talkgrp", [0], "12:00", 8, L], ["give", [2], "09:00", 9, "מחסן השכונה"], ["talk", [1], "12:30", 10, L],
    ["support", [3], "14:00", 0, "בטלפון"], ["bars", [], "", 0, "אצלך בבית"], ["watch", [], "", 0, "אצלך בבית"],
    ["aids", [], "", 0, "אצלך בבית"], ["meal", [0, 2, 4], "12:30", 0, "אצלך בבית"], ["cafe", [], "", 6, "קפה הפינה"], ["groom", [], "", 5, "במספרה או בבית"], ["flowers", [], "", 0, "אצלך בבית"],
  ],
  rm: [
    ["club", [0, 2], "10:00", 8, P], ["games", [3], "11:00", 9, P], ["art", [1], "11:00", 10, P],
    ["gym", [1, 4], "10:00", 9, P], ["chair", [0, 3], "11:00", 8, P], ["walk", [2], "08:30", 7, "הגן הציבורי"],
    ["talk", [2], "12:30", 11, L],
    ["phone1", [1], "13:00", 0, "אצלך בבית"], ["phoneg", [3], "12:30", 9, P], ["support", [0], "14:00", 0, "בטלפון"], ["bars", [], "", 0, "אצלך בבית"], ["watch", [], "", 0, "אצלך בבית"],
    ["cafe", [], "", 6, "קפה הפינה"], ["groom", [], "", 5, "במספרה או בבית"], ["flowers", [], "", 0, "אצלך בבית"],
  ],
};

export const PROVIDERS: Record<string, string> = {
  club: "עמותת שכנים", games: "עמותת שכנים", choir: "קול בשישים", art: "סדנת הצבע", gym: "סטודיו תנועה", chair: "סטודיו תנועה", balance: "מרכז צעד יציב", walk: "עמותת שכנים",
  memory: "מנוע חשיבה", talkgrp: "מרכז אוזן קשבת", give: "יד לשכן", talk: "מרכז אוזן קשבת", phone1: "דור מחובר", phoneg: "דור מחובר", support: "דור מחובר", bars: "בית בטוח", watch: "בית בטוח", aids: "בית בטוח", meal: "מטבח חם", cafe: "קפה הפינה", groom: "מספרת הדר", flowers: "פרחי הדקל",
};

export const COMP_NAMES: Record<string, string[]> = {
  pz: ["רונית", "אילנה", "מאיה"], tm: ["דפנה", "שירי", "נעמה"], bv: ["חנה", "אסתר"], bh: ["רים", "לינא", "סמאח"], rm: ["ברכה", "יעל"],
};

export const NAMES = {
  he: { m: ["משה", "יוסף", "אברהם", "דוד", "יעקב", "שמעון", "אליהו", "מאיר", "רחמים", "צבי", "נסים", "ברוך", "מרדכי", "עזרא", "שלמה", "בוריס", "לאון"], f: ["רחל", "שושנה", "מרים", "אסתר", "שרה", "חנה", "רבקה", "לאה", "ציפורה", "יהודית", "מזל", "ז'קלין", "תמר", "נטליה", "סימה", "ברכה", "פנינה", "אורה"] },
  ar: { m: ["מוחמד", "אחמד", "חסן", "ח'ליל", "עומר", "ג'מאל", "סעיד", "נביל", "פואד"], f: ["פאטמה", "עאישה", "ח'דיג'ה", "סמירה", "נאדיה", "אמינה", "זינב", "סועאד", "וידאד"] },
};
export const LETTERS = "אבגדהוזחטילמנסעפצקרש".split("");

/** כמה מפעילים לכל סוג שירות, לפי שכונה. הראשון הוא של פסגת זאב */
const MORE: Record<string, string[]> = {
  club: ["הבית הפתוח", "קפה של בוקר"], games: ["הבית הפתוח", "קפה של בוקר"], choir: ["מיתרים"], art: ["יד יוצרת", "צבע ואור"], gym: ["כוח לגיל", "גוף בתנועה"], chair: ["כוח לגיל", "גוף בתנועה"], balance: ["כוח לגיל"],
  walk: ["הבית הפתוח", "גוף בתנועה"], memory: ["ראש פתוח", "מועדון החשיבה"], talkgrp: ["קול ולב", "מעגלים"], give: ["לב השכונה", "קפה של בוקר"], talk: ["קול ולב", "מעגלים"], phone1: ["סבא דיגיטלי", "קליק"], phoneg: ["סבא דיגיטלי", "קליק"], support: ["סבא דיגיטלי", "קליק"],
  bars: ["בטוח בבית", "ידית טובה"], watch: ["קו חירום", "ידית טובה"], aids: ["רואים שומעים", "ידית טובה"], meal: ["מטבח השכונה"], cafe: ["קפה הדקל", "המאפייה"], groom: ["סלון אורה", "מספרת הגן"], flowers: ["פרחי הגן"],
};
const AT: Record<string, number> = { pz: 0, tm: 1, bv: 2, bh: 0, rm: 1 };
export function providerFor(key: string, nb: string) {
  const xs = [PROVIDERS[key]!, ...(MORE[key] ?? [])];
  return xs[(AT[nb] ?? 1) % xs.length]!;
}
/** מחיר המפעיל בנתוני ההדגמה. הראשון לפי הקטלוג, האחרים קרובים, ואחד חריג כדי שהניטור יתפוס אותו */
export function priceFor(key: string, nb: string): number | undefined {
  const k = AT[nb] ?? 1;
  const t = T[key]!;
  if (!k || t.cat === "qol" || t.gated) return undefined;
  if (key === "art" && nb === "bv") return Math.round(t.price * 1.35);
  return Math.round(t.price * (k === 1 ? 0.95 : 1.05));
}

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
