// רשומת מפגש למפגשי התרגול של החודש הקודם והנוכחי, מתוך הנוכחות שכבר רשומה: כמה היו, מי דיווח ומתי.
import { happened, sesKey } from "@sal-ishi/engine/attendance";
import { everyone, ptsOf } from "@sal-ishi/engine/core";
import type { Session, World } from "@sal-ishi/engine/types";
import { monthStart } from "@sal-ishi/engine/util";
import { USERS } from "./users";

export function records(w: World): World {
  const from = monthStart(monthStart(w.day) - 1);
  const made = new Map<string, Session>();
  const svcs = new Map(w.services.map((s) => [s.id, s]));
  const reporter = (prov: string) => USERS.find((u) => u.role === "provider" && u.prov === prov)?.id ?? prov;
  for (const p of everyone(w)) for (const e of p.enr) {
    const s = svcs.get(e.svc);
    if (!s) continue;
    for (const [d, k] of e.att) {
      if (d < from || d >= w.day || (k !== "came" && k !== "missed") || !happened(s, d)) continue;
      const key = sesKey(s.id, d);
      if (w.ops.ses?.[key]) continue;
      const r = made.get(key) ?? made.set(key, { svc: s.id, day: d, n: 0, came: [], guests: 0, rev: 1, by: reporter(s.provider), at: d, price: ptsOf(s), charged: {}, log: [] }).get(key)!;
      if (k !== "came") continue;
      r.came.push(e.id);
      r.n++;
      const on = (xs: [number, number, string][] | undefined) => (xs ?? []).reduce((a, l) => (l[0] === d && l[2] === e.id ? a + l[1] : a), 0);
      r.charged[e.id] = [on(p.led), on(p.sub)];
    }
  }
  for (const [key, r] of made) {
    r.log.push({ rev: 1, by: r.by, at: r.at, n: r.n, came: r.came.length, guests: 0 });
    (w.ops.ses ??= {})[key] = r;
  }
  return w;
}
