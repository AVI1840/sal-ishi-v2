// ניהול ספקים: מי צריך טיפול, איפה יש ביקוש, ואיפה תלויים בספק אחד. אותו מסך לרכזת, לניהול ולמטה.
import { useState } from "react";
import { CATS } from "@sal-ishi/engine/data";
import { suppliers, type Supplier } from "@sal-ishi/engine/goals";
import { cell } from "@sal-ishi/engine/metrics";
import { dependency, groupSuppliers } from "@sal-ishi/engine/supplier";
import type { World } from "@sal-ishi/engine/types";
import { dm, num, pct } from "@sal-ishi/engine/util";
import { act, useCalc } from "../store";
import { go } from "../nav";
import { Btn, Icon, Tag } from "../ui/kit";

type List = keyof ReturnType<typeof groupSuppliers>;
const LISTS: [List, string, string][] = [["act", "דורשים טיפול", "Bell"], ["grow", "ביקוש להרחבה", "TrendingUp"], ["top", "מצטיינים", "Heart"], ["all", "כולם", "Users"]];
const DOC: Record<Supplier["docs"], [string, string]> = { ok: ["בתוקף", "green"], soon: ["עומד לפוג", "amber"], bad: ["חסר או פג", "red"] };
const share = (v: number | null) => (v === null ? <span className="mut">מעט נתונים</span> : pct(v));
const kept = (s: Supplier) => (s.kept ? s.kept.kept / s.kept.n : null);

export function Suppliers({ w, can }: { w: World; /** מי שרשאי לשלוח תזכורת */ can: boolean }) {
  const d = useCalc((x) => ({ g: groupSuppliers(suppliers(x)), dep: dependency(x) }));
  const [list, setList] = useState<List>("act");
  const [sel, setSel] = useState<string | null>(null);
  const xs = d.g[list];
  const p = xs.find((s) => s.name === sel) ?? xs[0];
  // כשהפירוט מתחת לטבלה, גוללים אליו
  const pick = (name: string) => {
    setSel(name);
    if (matchMedia("(max-width:1180px)").matches) requestAnimationFrame(() => document.getElementById("sup-detail")?.scrollIntoView({ block: "start" }));
  };
  return (
    <div className="page">
      <div><h1>{d.g.all.length} ספקים בתוכנית. {d.g.act.length} צריכים טיפול</h1><p className="mut">כל מדד לבד. אין ציון משוקלל, כי המשקלות עוד לא הוכרעו.</p></div>
      <div className="chips" role="group" aria-label="רשימת עבודה">{LISTS.map(([k, t, icon]) => <button type="button" className="chip" key={k} aria-pressed={list === k} onClick={() => { setList(k); setSel(null); }}><Icon n={icon} s={18} />{t} <b className="num">{d.g[k].length}</b></button>)}</div>
      <div className="sups">
        <div className="card xs" tabIndex={0} role="region" aria-label="טבלת הספקים"><table className="tb rowcards">
          <thead><tr><th>ספק</th><th>אנשים</th><th>הגעה</th><th>התמדה</th><th>מפגשים שהתקיימו</th><th>מסמכים</th></tr></thead>
          <tbody>{xs.map((s) => (
            <tr key={s.name} className={p?.name === s.name ? "on" : ""}>
              <th scope="row"><button type="button" className="lnk" aria-pressed={p?.name === s.name} onClick={() => pick(s.name)}>{s.name}</button></th>
              <td className="num" data-l="אנשים">{cell(s.people)}</td><td className="num" data-l="הגעה">{share(s.arrival)}</td><td className="num" data-l="התמדה">{share(kept(s))}</td><td className="num" data-l="מפגשים שהתקיימו">{share(s.held)}</td>
              <td data-l="מסמכים"><Tag tone={DOC[s.docs][1]}>{DOC[s.docs][0]}</Tag></td>
            </tr>))}
            {!xs.length && <tr><td colSpan={6} className="mut">אין כרגע ספקים ברשימה הזאת.</td></tr>}</tbody>
        </table></div>
        {p && <section id="sup-detail" className="card pad col" aria-label={p.name} aria-live="polite">
          <h2>{p.name}</h2>
          <p className="mut">{p.nbs.join(", ")}. {p.groups} קבוצות, {cell(p.people)} אנשים{p.pay.due === null ? "" : `, ${num(p.pay.due)} ₪ בחודש שעבר`}. דיווח בזמן: {p.reporting === null ? "מעט נתונים" : pct(p.reporting)}</p>
          {p.todo.length ? <ul className="col">{p.todo.map((t) => (
            <li key={t.key} className="row sp wrap todo-row"><span className="grow"><b>{t.title}</b><br /><span className="sm mut">{t.text}</span></span>
              {!can ? <span className="sm mut">הפעולה אצל ניהול הספקים</span> : t.sent !== undefined ? <span className="sm"><Icon n="Check" s={16} /> נרשם ב-{dm(t.sent)}</span>
                : t.action ? <Btn v={t.urgent > 1 ? "main" : "line"} onClick={() => act({ t: "nag", key: t.key, who: p.name, text: `${t.title}. ${t.text}`, ...(t.did ? { did: t.did } : {}) })}>{t.action}<span className="sr">, {p.name}</span></Btn> : null}
            </li>))}</ul> : <p className="mut">אין כרגע מה לעשות.</p>}
          <h3>הקבוצות</h3>
          <ul className="gbars wide">{p.list.map((g) => <li key={g.id}><span>{g.name}, {g.nb}</span><span className="bar" aria-hidden><i style={{ width: `${Math.min(1, g.taken / Math.max(1, g.cap)) * 100}%` }} /></span><b className="num">{g.taken} מתוך {g.cap}</b></li>)}</ul>
          {can && <div><Btn icon="ArrowLeft" onClick={() => go("manage-services_prov")}>למסמכים ולמפעילים</Btn></div>}
        </section>}
      </div>
      <section className="card pad col">
        <h2>איפה תלויים בספק אחד</h2>
        <div className="xs" tabIndex={0} role="region" aria-label="תלות בספק יחיד"><table className="tb dep"><thead><tr><th>תחום</th>{d.dep.map((r) => <th key={r.nb}>{r.name}</th>)}</tr></thead><tbody>
          {d.dep[0]?.cells.map((c, i) => <tr key={c.cat}><th scope="row" style={{ color: "var(--ink)" }}>{CATS[c.cat].short}</th>{d.dep.map((r) => { const n = r.cells[i]!.n; return <td key={r.nb} className={n === 1 ? "one" : ""}>{n === 1 ? "ספק יחיד" : n === 0 ? "אין" : n}</td>; })}</tr>)}
        </tbody></table></div>
      </section>
    </div>
  );
}
