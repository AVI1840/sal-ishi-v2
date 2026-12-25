// מטרות התוכנית: מה מושג, כמה אפשר לסמוך על זה, ומה להחליט. המסך לא מחשב: הכול מהמנוע.
import { useState } from "react";
import { EVIDENCE, goals, beforeAfter, headline, threeNeeds, type Bar, type Evidence, type Goal, type Shift } from "@sal-ishi/engine/goals";
import { byNb, change, needs, outcome, type Need } from "@sal-ishi/engine/metrics";
import type { World } from "@sal-ishi/engine/types";
import { dm, num, pct } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, useCalc } from "../store";
import { Btn, Icon } from "../ui/kit";

const ICON: Record<string, string> = { prevent: "ShieldCheck", lonely: "Users", move: "Footprints", choice: "Heart", equal: "Scale", money: "ShoppingBasket", market: "Store", ready: "TrendingUp" };
const NEXT: Record<Goal["next"]["go"], [string, string]> = { needs: ["להחלטה", "needs"], places: ["לראות איפה", "state-places"], learn: ["לראות מה למדנו", "state-learn"], numbers: ["לראות את המספרים", "state-kpis"], suppliers: ["לניהול ספקים", "state-suppliers"] };
/** סוג הראיה: צורה ומילה, לא רק צבע */
const Ev = ({ e }: { e: Evidence }) => <span className="ev-k"><i className={e} aria-hidden />{EVIDENCE[e]}</span>;

function Bars({ xs, hot }: { xs: Bar[]; hot?: boolean }) {
  return <ul className="gbars">{xs.map((b, i) => <li key={b.name} className={hot && i === 0 && b.v !== null ? "hot" : ""}><span>{b.name}</span><span className="bar" aria-hidden><i style={{ width: `${(b.v ?? 0) * 100}%` }} /></span><b className="num">{b.text}</b></li>)}</ul>;
}

/** לעומת לפני התוכנית: בכל מדד כמה לא ירדו, ומתוכם כמה השתפרו. צבע תמיד עם מספר ומילה */
function Before({ n, rows }: { n: number; rows: Shift[] }) {
  return (
    <section className="card pad col since" aria-labelledby="since-h">
      <div className="row sp wrap"><h2 id="since-h">לעומת לפני התוכנית</h2><span className="sm mut">{num(n)} אנשים: המדידה בכניסה מול האחרונה</span></div>
      <ul>{rows.map((r) => (
        <li key={r.key}><b>{r.name}</b>
          {r.held === null ? <span className="mut">מעט נתונים</span> : <>
            <span className="held"><strong className="num">{pct(r.held)}</strong> לא ירדו</span>
            <span className="stk" aria-hidden><i className="u" style={{ flexGrow: r.up! }} /><i className="s" style={{ flexGrow: r.same! }} /><i className="d" style={{ flexGrow: r.down! }} /></span>
            <span className="sm num">השתפרו {pct(r.up!)} · ירדו {pct(r.down!)}</span>
          </>}
        </li>))}</ul>
      <p className="keys sm"><span><i className="u" />השתפרו</span><span><i className="s" />נשארו</span><span><i className="d" />ירדו</span></p>
      <p className="sm mut">בלי קבוצת השוואה עוד אי אפשר לייחס את זה לסל.</p>
    </section>
  );
}

export function Goals({ w }: { w: World }) {
  const d = useCalc((x) => ({ title: headline(x), gs: goals(x), c: change(x), s: beforeAfter(x), ns: needs(x), n: byNb(x).reduce((a, b) => a + b.n, 0) }));
  const [k, setK] = useState(d.gs[0]!.key);
  const g = d.gs.find((x) => x.key === k)!;
  const top = threeNeeds(d.ns);
  const approved = w.decisions.filter((x) => x.day === w.day && x.choice === "yes");
  const [go_, to] = NEXT[g.next.go];
  return (
    <div className="page">
      <div>
        <h1 className="lead">{d.title}</h1>
        <p className="mut">{num(d.n)} אנשים, ו-{num(d.c.two)} מהם כבר נמדדו פעמיים. {dm(w.day)}</p>
        {top.length > 0 && <div><Btn v="main" icon="ArrowDown" onClick={() => document.getElementById("decide")?.scrollIntoView({ block: "start" })}>{top.length === 1 ? "להחלטה שמחכה" : `ל-${top.length} ההחלטות שמחכות`}</Btn></div>}
      </div>
      {d.s.rows.length > 0 && <Before n={d.s.n} rows={d.s.rows} />}
      {([["people", "בשביל האנשים"], ["state", "בשביל המדינה"]] as const).map(([who, title]) => (
        <section key={who} className="col">
          <h2>{title}</h2>
          <div className="goals">{d.gs.filter((x) => x.who === who).map((x) => (
            <button type="button" key={x.key} className="goal" aria-pressed={k === x.key} aria-controls="goal-more" onClick={() => setK(x.key)}>
              <span className="t"><Icon n={ICON[x.key]!} />{x.name}</span>
              <span className="n num">{x.value}</span>
              <span>{x.what}</span>
              <small>{x.note}</small>
              <Ev e={x.evidence} />
            </button>))}</div>
        </section>
      ))}
      <section className="card pad goal-more" id="goal-more" aria-label={g.name} aria-live="polite">
        <div><h3>{g.weak.title}</h3><Bars xs={g.weak.bars} hot /></div>
        <div>
          <h3>{g.drivers.title}</h3>
          {g.drivers.bars.length > 0 && <Bars xs={g.drivers.bars} />}
          {g.drivers.lines.map((l) => <p key={l}>{l}</p>)}
          <p className="sm mut">{g.drivers.note}</p>
        </div>
        <div>
          <h3>המהלך הבא</h3>
          <p><b>{g.next.title}</b></p>
          <p className="mut">{g.next.text}</p>
          <div><Btn v="main" onClick={() => (to === "needs" ? document.getElementById("decide")?.scrollIntoView({ block: "start" }) : go(to))}>{go_}</Btn></div>
        </div>
      </section>
      <section className="col" id="decide">
        <h2>{top.length ? `${top.length === 1 ? "החלטה אחת שמחכה" : `${top.length === 2 ? "שתי" : "שלוש"} החלטות שמחכות`} לך` : "אין כרגע החלטות שמחכות"}</h2>
        <div className="acts">{top.map((n) => <Decide key={n.key} n={n} />)}</div>
        {d.ns.length > top.length && <div><Btn icon="ArrowLeft" onClick={() => go("state-now")}>לכל ההחלטות ({d.ns.length})</Btn></div>}
        {approved.length > 0 && <div className="card pad col" role="status">{approved.map((x) => <p key={x.id} className="row sp wrap"><b><Icon n="CircleCheck" s={18} /> אושר: {x.title}</b><span className="sm mut">{outcome(w, x).state}. בדיקה {dm(x.check)}</span></p>)}</div>}
      </section>
    </div>
  );
}
/** החלטה אחת: היום מול צפוי, עלות, ואישור */
function Decide({ n }: { n: Need }) {
  const s = n.shift;
  return (
    <article className="card pad col act">
      <h3>{n.title}</h3>
      <p>{n.why}</p>
      {s ? <div className="col" style={{ gap: 4 }}><span className="sm mut">{s.label}</span>
        {([["היום", s.from, "from"], ["צפוי", s.to, "to"]] as const).map(([t, v, c]) => <div key={t} className={`ba ${c}`}><span>{t}</span><span className="bar" aria-hidden><i style={{ width: `${s.max ? (v / s.max) * 100 : 0}%` }} /></span><b className="num">{v}</b></div>)}
      </div> : <dl className="mini">{n.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>}
      <p className="sm">{n.then}</p>
      <p className="sm mut">עלות: {n.cost}. ביצוע: {n.owner}.</p>
      <div className="row wrap"><Btn v="main" onClick={() => act({ t: "decide", key: n.key, choice: "yes" })}>{n.yes}<span className="sr">, {n.title}</span></Btn><Btn v="quiet" onClick={() => act({ t: "decide", key: n.key, choice: "later" })}>בעוד שבועיים<span className="sr">, {n.title}</span></Btn></div>
    </article>
  );
}
