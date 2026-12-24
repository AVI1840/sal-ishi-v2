// איפה להתמקד: אותן שכונות בארבע עדשות. כל סימן הוא אדם, בלי זיהוי.
import { useState } from "react";
import { CATS, FLOOR, SMALL } from "@sal-ishi/engine/data";
import { places, type Place } from "@sal-ishi/engine/goals";
import { cell } from "@sal-ishi/engine/metrics";
import type { World } from "@sal-ishi/engine/types";
import { pct } from "@sal-ishi/engine/util";
import { useCalc } from "../store";
import { Icon } from "../ui/kit";

type Lens = keyof Place["focus"];
const LENS: [Lens, string, string][] = [["use", "שימוש", "Users"], ["load", "ליווי", "Phone"], ["supply", "היצע ובחירה", "ShoppingBasket"], ["out", "תוצאות", "TrendingUp"]];
const GROUPS = [["moving", "בתנועה"], ["need", "צריכים יד"], ["start", "בהתחלה"]] as const;

/** עיגול מלא, מעוין, ועיגול ריק: אף פעם לא רק צבע */
const Mark = ({ k, x, y }: { k: "moving" | "need" | "start" | "rest"; x: number; y: number }) =>
  k === "need" ? <rect className="need" x={x - 3.6} y={y - 3.6} width="7.2" height="7.2" transform={`rotate(45 ${x} ${y})`} /> : <circle className={k} cx={x} cy={y} r={k === "start" ? 3.6 : 4.2} />;
function Dots({ p }: { p: Place }) {
  // תא מוסתר לא מצויר, כדי שאי אפשר יהיה לספור אותו
  const all = [...GROUPS.flatMap(([k]) => Array<"moving" | "need" | "start" | "rest">((p.field[k] ?? 0) > 1 ? p.field[k]! : 0).fill(k)), ...Array<"rest">(p.rest).fill("rest")];
  const c = 18, g = 11;
  return <svg className="dots-f" viewBox={`0 0 ${c * g} ${Math.max(1, Math.ceil(all.length / c)) * g}`} aria-hidden>{all.map((k, i) => <Mark key={i} k={k} x={(c - 1 - (i % c)) * g + g / 2} y={Math.floor(i / c) * g + g / 2} />)}</svg>;
}
const shown = (n: number | null) => (n === null ? "לא מוצג" : n === 1 ? `פחות מ-${SMALL}` : String(n));

export function Places({ w }: { w: World }) {
  const xs = useCalc((x) => places(x));
  const [l, setL] = useState<Lens>("use");
  const hot = xs.filter((p) => p.focus[l]);
  return (
    <div className="page">
      <div><h1>{hot.length ? `איפה להתמקד: ${hot.map((p) => p.name).join(", ")}` : "אין שכונה שבולטת לרעה"}</h1></div>
      <div className="chips" role="group" aria-label="לפי מה להסתכל">{LENS.map(([k, t, icon]) => <button type="button" className="chip" key={k} aria-pressed={l === k} onClick={() => setL(k)}><Icon n={icon} s={18} />{t}</button>)}</div>
      <p className="legend sm">{l === "use" ? <>
        {GROUPS.map(([k, t]) => <span key={k}><svg width="14" height="14" className="dots-f" aria-hidden><Mark k={k} x={7} y={7} /></svg>{t}{k === "need" ? `: פחות מ-${pct(w.rules.redFlag)} מהסל` : k === "start" ? ": בחודש הראשון" : ""}</span>)}
        {xs.some((p) => p.rest) && <span><svg width="14" height="14" className="dots-f" aria-hidden><Mark k="rest" x={7} y={7} /></svg>לא מפורט, כדי לא לחשוף קבוצה קטנה</span>}
        <span className="mut">כל סימן הוא אדם, בלי זיהוי</span></>
        : l === "load" ? <span className="mut">כמה אנשים לכל מלווה. התקן: עד {w.rules.caseload}</span>
          : l === "supply" ? <span className="mut">כמה סוגי שירות יש בכל תחום. המינימום: {FLOOR}. כך לאדם יש ממה לבחור</span>
            : <span className="mut">מבין מי שנמדדו פעמיים. קשר, לא סיבה</span>}</p>
      <div className="hoods">{xs.map((p) => (
        <article className={`card pad col hood${p.focus[l] ? " w" : ""}`} key={p.id} aria-label={p.name}>
          <h2>{p.name}</h2>
          {p.focus[l] && <p className="flag"><i aria-hidden />להתמקד כאן</p>}
          {l === "use" && <>
            <p><b className="big num">{pct(p.util)}</b> <span className="mut nw">ניצול, {p.n} אנשים</span></p>
            <Dots p={p} />
            <p className="sm mut">{GROUPS.map(([k, t]) => `${t}: ${shown(p.field[k])}`).join(" · ")}</p>
          </>}
          {l === "load" && <>
            <p><b className="big num">{p.load}</b> <span className="mut">אנשים למלווה</span></p>
            <div className="ub"><div className="bar" role="img" aria-label={`${p.load}, התקן ${w.rules.caseload}`}><i style={{ width: `${Math.min(100, p.load / 1.2)}%` }} /><u style={{ insetInlineStart: `${w.rules.caseload / 1.2}%` }} /></div></div>
            <p className="sm mut">פניות באיחור: {cell(p.late)}</p>
            <p className="sm mut">{p.first} ימים עד שירות ראשון</p>
          </>}
          {l === "supply" && <ul className="col" style={{ gap: 4 }}>{p.cats.map((c) => <li key={c.cat} className={`row sp cv${c.ok ? "" : " lo"}`}><span>{CATS[c.cat].short}</span><span><b className="num">{c.n}</b>{!c.ok && <small> חסר{c.asked ? `, ${cell(c.asked)} ביקשו` : ""}</small>}</span></li>)}</ul>}
          {l === "out" && <>
            <ul className="gbars">{p.out.map((b) => <li key={b.name}><span>{b.name}</span><span className="bar" aria-hidden><i style={{ width: `${(b.v ?? 0) * 100}%` }} /></span><b className="num">{b.text}</b></li>)}</ul>
            <p className="sm mut">{cell(p.two)} נמדדו פעמיים</p>
          </>}
        </article>
      ))}</div>
    </div>
  );
}
