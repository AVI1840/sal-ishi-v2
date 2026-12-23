// משתמשי התרגול. אותם תפקידים והיקפים בדפדפן ובשרת במצב תרגול.
import type { User } from "@sal-ishi/engine/access";

export const USERS: User[] = [
  { id: "ronit", name: "רונית", role: "companion", comp: "pz-c0" },
  { id: "studio", name: "סטודיו תנועה", role: "provider", prov: "סטודיו תנועה" },
  { id: "ops-pz", name: "רכזת פסגת זאב", role: "ops", nbs: ["pz"] },
  { id: "fin", name: "בקרה כספית", role: "ops", fin: true },
  // משתמש כספים שני: מי שאישר חשבון לא רושם את ההעברה שלו
  { id: "fin2", name: "חשבות", role: "ops", fin: true },
  { id: "ops", name: "ניהול ותפעול", role: "ops", hq: true, research: true, admin: true },
  { id: "prof", name: "הגורם המקצועי", role: "ops", prof: true },
  { id: "state", name: "מטה התוכנית", role: "state" },
  { id: "haim", name: "אזרח לדוגמה", role: "citizen", pid: "pz-000" },
  { id: "ilana", name: "אילנה", role: "companion", comp: "pz-c1" },
];
