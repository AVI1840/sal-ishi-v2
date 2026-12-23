// מי נכנס לתרגול. כל תפקיד רואה רק את שלו, בדיוק כמו משתמש אמיתי.
import type { User } from "@sal-ishi/engine/access";
import { active, full, nextOf, svcOf } from "@sal-ishi/engine/core";
import type { Person, World } from "@sal-ishi/engine/types";

/** המשתמשים של עולם המסלול המודרך, לבדיקות */
export const STORY_USERS: User[] = [
  { id: "ops", name: "ניהול ותפעול", role: "ops", hq: true, research: true, admin: true },
  { id: "fin", name: "בקרה כספית", role: "ops", fin: true },
  { id: "prof", name: "הגורם המקצועי", role: "ops", prof: true },
  { id: "ops-pz", name: "רכזת פסגת זאב", role: "ops", nbs: ["pz"] },
  { id: "ronit", name: "רונית", role: "companion", comp: "pz-c0" },
  { id: "ilana", name: "אילנה", role: "companion", comp: "pz-c1" },
  { id: "studio", name: "סטודיו תנועה", role: "provider", prov: "סטודיו תנועה" },
  { id: "haim", name: "חיים", role: "citizen", pid: "pz-000" },
  { id: "state", name: "מטה התוכנית", role: "state" },
];

/** מי שיש לו היום מה לעשות: הצעה שמחכה לתשובה, מפגש קרוב, ושני שירותים פעילים לפחות */
function citizen(w: World): Person {
  const next = (p: Person) => Math.min(...active(p).filter((e) => svcOf(w, e.svc).hour).map((e) => nextOf(w, e) ?? 99));
  const score = (p: Person) => (p.enr.some((e) => e.status === "proposed") ? 40 : 0) + Math.min(3, active(p).length) * 10 - (next(p) - w.day) * 3 + (p.barriers.some((b) => b.solved === undefined) ? 0 : 5);
  return w.people.filter((p) => p.comp === "pz-c0" && p.lang === "עברית" && p.hospital === undefined && active(p).length > 1 && next(p) < 99).sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1))[0]!;
}
/** מי נכנס לתרגול: משתמש אחד לכל תפקיד, על אותם נתונים */
export function users(w: World): User[] {
  const p = citizen(w);
  return [
    { id: "citizen", name: full(p), role: "citizen", pid: p.id },
    { id: "companion", name: w.comps.find((c) => c.id === p.comp)!.name, role: "companion", comp: p.comp },
    { id: "provider", name: "סטודיו תנועה", role: "provider", prov: "סטודיו תנועה" },
    { id: "coordinator", name: `רכזת ${w.nbs.find((n) => n.id === p.nb)!.name}`, role: "ops", nbs: [p.nb] },
    { id: "ops", name: "ניהול ותפעול", role: "ops", hq: true, research: true },
    { id: "fin", name: "בקרה כספית", role: "ops", fin: true },
    { id: "prof", name: "הגורם המקצועי", role: "ops", prof: true },
    { id: "state", name: "מטה התוכנית", role: "state" },
  ];
}
