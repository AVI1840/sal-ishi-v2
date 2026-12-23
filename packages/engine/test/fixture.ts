// עולם קטן לבדיקות: שכונה אחת שעובדת ואחת בהקמה, שתי מלוות, שלושה מפעילים וכמה אנשים. הכול בדוי.
import type { User } from "../src/access";
import { step, type Book, type Entry, type Identity } from "../src/step";
import type { Action, Enrollment, Person, Service, World } from "../src/types";
import { wd } from "../src/util";
import { empty } from "../src/world";

export const DAY = 70;

export const USERS = {
  hq: { id: "hq", name: "מטה", role: "ops", hq: true },
  coord: { id: "coord", name: "רכזת", role: "ops", nbs: ["n1"] },
  other: { id: "coord2", name: "רכזת אחרת", role: "ops", nbs: ["n2"] },
  fin: { id: "fin", name: "בקרה", role: "ops", fin: true },
  fin2: { id: "fin2", name: "חשבות", role: "ops", fin: true },
  prof: { id: "prof", name: "מקצועי", role: "ops", prof: true },
  comp: { id: "comp", name: "מלווה", role: "companion", comp: "c1" },
  vendor: { id: "vendor", name: "מפעיל", role: "provider", prov: "מפעיל א" },
  vendor2: { id: "vendor2", name: "מפעיל ב", role: "provider", prov: "מפעיל ב" },
  citizen: { id: "cit", name: "אזרח", role: "citizen", pid: "p1" },
  state: { id: "state", name: "מטה התוכנית", role: "state" },
} satisfies Record<string, User>;
export type Uid = keyof typeof USERS;

const person = (id: string, x: Partial<Person> = {}): Person => ({
  id, first: `אדם ${id}`, last: "בדוי", g: "f", age: 78, level: 2, nb: "n1", comp: "c1", lang: "עברית", mobility: "walk", alone: false, morning: true, goals: ["people"], barriers: [],
  channel: "phone", joined: 0, lastContact: 0, tries: 0, enr: [], led: [], dismissed: {}, share: false, meas: [], ...x,
});
const service = (id: string, tpl: string, hour: string, x: Partial<Service> = {}): Service => ({ id, tpl, nb: "n1", days: hour ? [wd(DAY)] : [], hour, walk: 5, place: "מתנ״ס", provider: "מפעיל א", opened: 0, cancelP: 0, taken: 0, ...x });
export const enr = (id: string, svc: string, x: Partial<Enrollment> = {}): Enrollment => ({ id, svc, start: DAY - 60, status: "active", by: "companion", att: [], ...x });

export function mk(): World {
  const w = empty(DAY);
  w.seq = 1000;
  w.nbs = [
    { id: "n1", name: "שכונה א", n: 60, lang: "עברית" },
    { id: "n2", name: "שכונה ב", n: 60, lang: "עברית", setup: { opens: DAY + 30, from: DAY, checks: {} } },
  ];
  w.comps = [{ id: "c1", name: "מלווה א", nb: "n1" }, { id: "c2", name: "מלווה ב", nb: "n1" }, { id: "c3", name: "מלווה ג", nb: "n1", away: { until: DAY + 5, cover: "c2" } }];
  const docs = () => ({ agreement: DAY + 400, insurance: DAY + 400, staff: DAY + 400, access: DAY + 400, training: DAY + 400 });
  w.ops.prov = [{ id: "v1", name: "מפעיל א", docs: docs() }, { id: "v2", name: "מפעיל ב", docs: docs() }, { id: "v3", name: "מפעיל ג", docs: {} }];
  w.services = [
    service("s1", "club", "09:00", { taken: 2 }),
    service("s2", "gym", "15:00"),
    service("s4", "bars", "", { taken: 1 }),
    service("s5", "meal", "12:00"),
    service("s6", "walk", "09:30", { provider: "מפעיל ב" }),
  ];
  w.people = [
    person("p1", { family: { name: "בת", rel: "בת", on: true }, enr: [enr("e1", "s1", { att: [[DAY - 7, "came"]] }), enr("e2", "s2", { status: "proposed", start: DAY }), enr("e3", "s4", { order: DAY - 2 })] }),
    person("p2", { ext: "x-1", enr: [enr("e4", "s1")] }),
    person("p3", { comp: "c1" }),
  ];
  w.ops.cases = [{ id: "k1", nb: "n1", k: "fall", day: DAY, by: "companion", pid: "p1" }, { id: "k0", nb: "n1", k: "fall", day: DAY - 9, by: "companion", done: DAY - 8, res: "care" }];
  w.ops.req = [{ id: "r1", pid: "p2", nb: "n1", k: "appeal", why: "ל", day: DAY, at: "hq", st: "open" }];
  w.ops.sug = [{ id: "u1", nb: "n1", by: "צוות", name: "ספק חדש", tpl: "club", note: "n", day: DAY, st: "open" }];
  w.ops.asks = [{ id: "f1", svc: "s1", day: DAY - 14, n: 1, came: ["e1"], guests: 0, why: "לא נשלח בזמן", by: "vendor", at: DAY - 10, st: "open", rev: -1 }];
  Object.assign(w.rules.policy, { contrib: 10, contribCap: 50, mealWeeks: 4, meal12: 1, meal3: 1, discComp: 20, discMgr: 40 });
  return w;
}

export function book(practice = false) {
  const entries: Entry[] = [];
  const names = new Map<string, Identity>();
  const b: Book<void> = { practice, who: (x) => names.get(x), record: (e, ids) => { entries.push(e); for (const i of ids) names.set(i.ext, i); } };
  return { b, entries };
}
/** מריץ פעולה ומחזיר את התשובה והרישום */
export function run(w: World, u: Uid, a: Action, practice = true) {
  const { b, entries } = book(practice);
  return { r: step(w, USERS[u], a, b), entries };
}
