import type { World } from "./types";

/** חישוב מצטבר: בדפדפן של המטה מגיע מוכן מהשרת, ובכל מקום אחר מחושב כאן */
export const agg = <A extends unknown[], R>(name: string, f: (w: World, ...a: A) => R, key: (...a: A) => string = (...a) => a.map(String).join("|")) => (w: World, ...a: A): R => (w.agg?.[`${name}|${key(...a)}`] as R | undefined) ?? f(w, ...a);
