// תמונה ארצית מתוך כמה רשויות. כל רשות מנהלת את עצמה לבד, וכאן רק מחברים כדי לחשב מדדים מצטברים.
import type { World } from "./types";

/** המזהים שונים בין רשויות, ולכן החיבור הוא שרשור. החלטה ארצית נרשמת בכל רשות, ומוצגת פעם אחת */
export function nation(ws: World[]): World {
  const top = ws.reduce((a, b) => (b.rules.version > a.rules.version ? b : a));
  const once = <X,>(xs: X[], key: (x: X) => string | null) => {
    const seen = new Set<string>();
    return xs.filter((x) => { const k = key(x); return k === null || (!seen.has(k) && !!seen.add(k)); });
  };
  return {
    ...top,
    // הרשות המאחרת קובעת את היום, כדי שהמדדים יחושבו על אותו חלון בכולן
    day: Math.min(...ws.map((w) => w.day)),
    nbs: ws.flatMap((w) => w.nbs), comps: ws.flatMap((w) => w.comps), services: ws.flatMap((w) => w.services), people: ws.flatMap((w) => w.people), past: ws.flatMap((w) => w.past ?? []),
    log: once(ws.flatMap((w) => w.log.filter((l) => l.kind === "decision" && !l.pid)).sort((a, b) => a.day - b.day), (l) => (l.role === "state" ? `${l.day}|${l.text}` : null)),
    decisions: once(ws.flatMap((w) => w.decisions).sort((a, b) => a.day - b.day), (d) => (d.nb ? null : `${d.day}|${d.key}`)),
    asked: Object.assign({}, ...ws.map((w) => w.asked)) as World["asked"],
    ops: { ...top.ops, prov: ws.flatMap((w) => w.ops.prov), pay: {}, nag: {}, batches: ws.flatMap((w) => w.ops.batches), req: ws.flatMap((w) => w.ops.req ?? []), sug: ws.flatMap((w) => w.ops.sug ?? []), comm: ws.flatMap((w) => w.ops.comm ?? []), left: ws.flatMap((w) => w.ops.left ?? []), cases: ws.flatMap((w) => w.ops.cases ?? []) },
    last: null, agg: undefined, pals: undefined,
  };
}
