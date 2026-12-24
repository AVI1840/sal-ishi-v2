// פתיחת משתמשים מקובץ: בודק כל שורה ומתרגם שמות של מלווה, מפעיל ושכונה למזהים. אזרחים לא נפתחים כאן.
import { parse } from "./intake";
import { csv } from "./reports";
import type { World } from "./types";

export interface UserRow { id: string; name: string; role: string; scope: Record<string, unknown>; active: boolean }
export interface UserLine { n: number; id: string; name: string; state?: "new" | "update" | "same"; row?: UserRow; why?: string }

const HEADS = { id: "מזהה", name: "שם", role: "תפקיד", comp: "מלווה", prov: "מפעיל", nbs: "שכונות", extra: "הרשאות" };
const ROLES: Record<string, string> = { "ניהול": "ops", "מלווה": "companion", "מפעיל": "provider", "מטה": "state" };
const EXTRA: Record<string, string> = { "ניהול ארצי": "hq", "בקרה כספית": "fin", "גורם מקצועי": "prof", "חוקר": "research", "מנהל משתמשים": "admin" };
export const MAX_USERS = 2000;

const list = (x: string) => x.split(/[;|+]/).map((s) => s.trim()).filter(Boolean);
const key = (s: Record<string, unknown>) => JSON.stringify(Object.keys(s).sort().map((k) => [k, s[k]]));

export function checkUsers(w: World, text: string, existing: UserRow[], me: string): { missing: string[]; lines: UserLine[] } {
  const [head = [], ...rows] = parse(text);
  const at = (k: keyof typeof HEADS) => head.indexOf(HEADS[k]);
  const missing = (["id", "name", "role"] as const).filter((k) => at(k) < 0).map((k) => HEADS[k]);
  if (missing.length) return { missing, lines: [] };
  const seen = new Set<string>();
  const old = new Map(existing.map((u) => [u.id, u]));
  const lines = rows.slice(0, MAX_USERS).map((r, i): UserLine => {
    const get = (k: keyof typeof HEADS) => (r[at(k)] ?? "").trim();
    const [id, name, word] = [get("id"), get("name"), get("role")];
    const line = { n: i + 2, id, name };
    const no = (why: string): UserLine => ({ ...line, why });
    if (!id || id.length > 100) return no("חסר מזהה מספק ההזדהות");
    if (seen.has(id)) return no("אותו מזהה פעמיים בקובץ");
    seen.add(id);
    if (id === me) return no("אי אפשר לשנות את עצמך");
    if (!name) return no("חסר שם");
    if (word === "אזרח") return no("אזרח לא נפתח כאן. הוא מקבל קישור אישי מהמלווה");
    const role = ROLES[word];
    if (!role) return no(`תפקיד לא מוכר: ${word || "ריק"}. אפשר ${Object.keys(ROLES).join(", ")}`);
    const scope: Record<string, unknown> = {};
    if (role === "companion") {
      const xs = w.comps.filter((c) => c.name === get("comp"));
      if (xs.length !== 1) return no(xs.length ? `יש כמה בשם ${get("comp")} בעמודת מלווה` : `אין מלווה בשם ${get("comp") || "ריק"}. קודם מוסיפים בצוות`);
      scope.comp = xs[0]!.id;
    }
    if (role === "provider") {
      if (!w.ops.prov.some((p) => p.name === get("prov"))) return no(`אין מפעיל בשם ${get("prov") || "ריק"}`);
      scope.prov = get("prov");
    }
    if (role === "ops") {
      const nbs: string[] = [];
      for (const n of list(get("nbs"))) {
        const x = w.nbs.find((y) => y.name === n);
        if (!x) return no(`אין שכונה בשם ${n}`);
        nbs.push(x.id);
      }
      if (nbs.length) scope.nbs = nbs;
      for (const e of list(get("extra"))) {
        if (!EXTRA[e]) return no(`הרשאה לא מוכרת: ${e}. אפשר ${Object.keys(EXTRA).join(", ")}`);
        scope[EXTRA[e]!] = true;
      }
    }
    const row: UserRow = { id, name, role, scope, active: true };
    const x = old.get(id);
    const state = !x ? "new" : x.active && x.name === name && x.role === role && key(x.scope) === key(scope) ? "same" : "update";
    return { ...line, state, row };
  });
  return { missing: [], lines };
}

/** תבנית להורדה: הכותרות ושורה לדוגמה לכל תפקיד, עם שמות שקיימים במערכת */
export function userTemplate(w: World): string {
  const rows = [Object.values(HEADS)];
  if (w.comps[0]) rows.push(["user1@example.org", "שם לדוגמה", "מלווה", w.comps[0].name, "", "", ""]);
  if (w.ops.prov[0]) rows.push(["user2@example.org", "שם לדוגמה", "מפעיל", "", w.ops.prov[0].name, "", ""]);
  if (w.nbs[0]) rows.push(["user3@example.org", "שם לדוגמה", "ניהול", "", "", w.nbs[0].name, ""]);
  return csv(rows);
}
