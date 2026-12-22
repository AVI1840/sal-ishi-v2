import type { RoleId } from "./tasks";

export interface Row {
  at: string;
  role: RoleId;
  tasks: ("self" | "help" | "no")[];
  ease: number;
  point: "yes" | "part" | "no";
  again: "yes" | "maybe" | "no";
  fix: string[];
  free: string;
  min: number;
}
const KEY = "sal-trial-1";
let mem: Row[] = [];
export function list(): Row[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Row[]; } catch { return mem; }
}
/** נשמר רק במכשיר הזה. מחזיר false כשהדפדפן חוסם שמירה, ואז זה נשאר עד לסגירת הדף */
export function save(r: Row): boolean {
  const xs = [...list(), r];
  mem = xs;
  try { localStorage.setItem(KEY, JSON.stringify(xs)); return true; } catch { return false; }
}
export function wipe() {
  mem = [];
  try { localStorage.removeItem(KEY); } catch { /* אין אחסון */ }
}
