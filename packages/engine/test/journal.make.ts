// כותב את היומן השמור journal.json. מריצים רק כשמוסיפים תרחיש חדש, אף פעם לא כדי להעביר בדיקה שנכשלה:
// npx vite-node packages/engine/test/journal.make.ts
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { User } from "../src/access";
import { capOf, check, compNow, sessions, svcOf, tpl } from "../src/core";
import { checkFile, sample } from "../src/intake";
import { recommend } from "../src/match";
import { DOC_IDS, gaps, payments, spread, unassigned } from "../src/ops";
import { empty } from "../src/rules";
import { redo, step, SYSTEM, type Event, type Identity } from "../src/step";
import type { Action, Role } from "../src/types";
import { monthEnd, monthStart, wd } from "../src/util";

const start = 100;
const w = empty(start);
const events: Event[] = [];
const names = new Map<string, Identity>();
let n = 0;
const did = (u: User, a: Action) => {
  const r = step(w, u, a, `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, { who: (x) => names.get(x), record: (e, ids) => { events.push(structuredClone(e)); for (const x of ids) names.set(x.ext, x); } });
  if (!r.ok) throw new Error(`${a.t}: ${r.why}`);
};
const hq: User = { id: "hq", name: "מטה", role: "ops", hq: true };
const st: User = { id: "st", name: "מדינה", role: "state" };
did(SYSTEM, { t: "rules", rules: { policy: { ...w.rules.policy, discComp: 25, discMgr: 50 } }, label: "ערכי פתיחה" });
did(hq, { t: "nbadd", name: "שכונה א", n: 40, opens: start + 20, lang: "עברית" });
const nb = w.nbs[0]!.id;
for (const name of ["מפעיל א", "מפעיל ב"]) {
  did(hq, { t: "prov", name });
  for (const doc of DOC_IDS) did(hq, { t: "provdoc", id: w.ops.prov.at(-1)!.id, doc, until: start + 365 });
}
for (const [i, t] of ["club", "games", "choir", "gym", "chair", "walk", "talkgrp", "give", "talk", "phone1", "phoneg", "support", "bars", "aids", "watch"].entries())
  did(hq, { t: "svcadd", nb, tpl: t, provider: i % 3 ? "מפעיל א" : "מפעיל ב", days: ["bars", "aids", "watch"].includes(t) ? [] : [i % 5, (i + 2) % 5], hour: ["bars", "aids", "watch"].includes(t) ? "" : `${String(9 + (i % 6)).padStart(2, "0")}:00`, place: "מרכז", walk: 4 + (i % 7), cap: t === "chair" ? 4 : 20, start });
for (const name of ["מלווה א", "מלווה ב"]) did(hq, { t: "compadd", nb, name });
const rows = checkFile(w, sample(nb, 30)).lines.flatMap((l) => (l.ok ? [l.ok] : []));
did(hq, { t: "import", nb, file: "דוגמה", rows, bad: 0 });
did(hq, { t: "assign", moves: spread(w, unassigned(w)) });
for (const k of ["deal", "privacy", "train", "drill"]) did(hq, { t: "nbcheck", nb, k, on: true });
did(SYSTEM, { t: "tick", days: 5 });
did(hq, { t: "nbopen", nb });
if (w.nbs[0]!.setup) throw new Error("השכונה לא נפתחה");
const comp = (id: string): User => ({ id: `u-${id}`, name: "מלווה", role: "companion", comp: id });
const prov = (name: string): User => ({ id: `u-${name}`, name, role: "provider", prov: name });
const cit = (pid: string): User => ({ id: `u-${pid}`, name: "אדם", role: "citizen", pid });
const R = (role: Role) => role;
const goals = [["people", "move"], ["move", "family"], ["learn", "create"], ["give", "calm"]] as const;
const bars = [["alone"], ["fall"], [], ["digital", "shy"]] as const;
w.people.forEach((p, i) => {
  did(comp(p.comp), { t: "welcome", pid: p.id, goals: [...goals[i % 4]!], barriers: [...bars[i % 4]!], a: [i % 4, 1, 2, 1, i % 3, 1], channel: i % 2 ? "app" : "phone", avoid: i === 5 });
  for (const m of recommend(w, p, 6).filter((x) => !x.block).slice(0, 2)) if (!check(w, p, m.s)) did(comp(p.comp), { t: "enroll", pid: p.id, svc: m.s.id, role: R("companion") });
});
const act = (k = 0) => w.people.filter((p) => p.enr.some((e) => e.status === "active" && svcOf(w, e.svc).hour))[k]!;
// שישה שבועות של עבודה: נוכחות, ביטולים, שיחות, אשפוז והיעדרות
for (let d = 0; d < 42; d++) {
  for (const s of w.services) {
    if (!s.hour || s.opened > w.day || !sessions(s, w.day, w.day + 1).length) continue;
    const xs = w.people.filter((p) => p.hospital === undefined).flatMap((p) => p.enr.filter((e) => e.svc === s.id && e.status === "active" && e.start <= w.day && !e.att.some((a) => a[0] === w.day)));
    if (xs.length && (d < 34 || s.tpl !== "club")) did(prov(s.provider), { t: "roll", svc: s.id, came: xs.filter((_, i) => (i + d) % 4 !== 0).map((e) => e.id) });
  }
  if (d % 6 === 2) { const p = act(d % 5); did(comp(compNow(w, p)), { t: "noanswer", pid: p.id }); }
  if (d === 3) { const p = act(1); const e = p.enr.find((x) => x.status === "active" && svcOf(w, x.svc).hour)!; const day = sessions(svcOf(w, e.svc), w.day + 1, w.day + 9)[0]!; did(cit(p.id), { t: "cancel", pid: p.id, eid: e.id, day, role: R("citizen") }); }
  if (d === 5) { const p = act(2); const m = recommend(w, p, 9).find((x) => !x.block)!; did(comp(compNow(w, p)), { t: "propose", pid: p.id, svc: m.s.id }); did(cit(p.id), { t: "answer", pid: p.id, eid: p.enr.at(-1)!.id, yes: true }); }
  if (d === 8) { const p = act(3); const s = recommend(w, p, 9).find((x) => !x.block && tpl(x.s).kind !== "product")!.s; did(comp(compNow(w, p)), { t: "talk", pid: p.id, note: "דיברנו", barriers: ["mood"], fixes: [{ k: "add", svc: s.id }], consent: "voice" }); }
  if (d === 9) { const p = act(4); const s = w.services.find((x) => x.tpl === "aids")!; if (!check(w, p, s)) { did(comp(compNow(w, p)), { t: "enroll", pid: p.id, svc: s.id, role: R("companion") }); did(prov(s.provider), { t: "deliver", pid: p.id, eid: p.enr.at(-1)!.id, role: R("provider") }); } }
  if (d === 10) { const p = act(5); did(comp(compNow(w, p)), { t: "hospital", pid: p.id, on: true }); }
  if (d === 19) { const p = w.people.find((x) => x.hospital !== undefined)!; did(comp(compNow(w, p)), { t: "hospital", pid: p.id, on: false }); }
  if (d === 12) { const p = act(6); did(comp(compNow(w, p)), { t: "disc", pid: p.id, pct: 50, why: "לפי נוהל" }); const r = w.ops.req?.find((x) => x.st === "open"); if (r) did(hq, { t: "reqset", id: r.id, ok: true }); }
  if (d === 14) did(hq, { t: "away", comp: w.comps[0]!.id, until: w.day + 6, cover: w.comps[1]!.id });
  if (d === 23) { const p = act(7); const e = p.enr.find((x) => x.status === "active" && svcOf(w, x.svc).hour)!; const s = recommend(w, p, 9).find((x) => !x.block && tpl(x.s).kind !== "product")!.s; did(comp(compNow(w, p)), { t: "swap", pid: p.id, eid: e.id, svc: s.id, role: R("companion") } as Action); }
  if (d === 25) { const p = act(8); did(comp(compNow(w, p)), { t: "measure", pid: p.id, a: [2, 2, 2, 2, 2, 2], sat: 2 }); }
  if (d === 26) did(st, { t: "decide", key: `open|${nb}|balance`, choice: "yes" });
  did(SYSTEM, { t: "tick", days: 1 });
}
for (const g of gaps(w, start, w.day)) did(hq, { t: "roll", svc: g.s.id, day: g.day, came: [] });
const m = monthStart(monthStart(w.day) - 1);
for (const r of payments(w, m).filter((x) => !x.gaps && x.sum)) { did(hq, { t: "pay", month: m, prov: r.prov, sum: r.sum }); did(hq, { t: "payref", month: m, prov: r.prov, ok: true, ref: "A-1" }); }

const print = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const again = empty(start);
const prints: Record<string, string> = {};
events.forEach((e, i) => { redo(again, e.action, (x) => names.get(x)); if ((i + 1) % 10 === 0 || i === events.length - 1) prints[i + 1] = print(again); });
fs.writeFileSync(new URL("./journal.json", import.meta.url), `{"start":${start},"names":${JSON.stringify([...names.values()])},\n"prints":${JSON.stringify(prints)},\n"events":[\n${events.map((e) => JSON.stringify(e)).join(",\n")}\n]}\n`);
console.log(events.length, new Set(events.map((e) => e.action.t)).size, [...new Set(events.map((e) => e.action.t))].join(" "), w.ops.pay, monthEnd(m) <= w.day, wd(w.day), capOf(w.services[0]!));
