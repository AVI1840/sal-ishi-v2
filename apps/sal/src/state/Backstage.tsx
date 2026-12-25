// מאחורי הקלעים: מה הסוכנים עושים, איך האלגוריתם מדרג, אילו הגדרות בתוקף, ומה הגבולות.
// שינוי רק למטה התוכנית. הניהול הארצי רואה את אותו מסך בלי כפתורים.
import { useEffect, useState } from "react";
import { AGENT_EFFECT, LIMITS, probe, rerank, type Group } from "@sal-ishi/engine/backstage";
import { AGENT_IDS } from "@sal-ishi/engine/data";
import { agents } from "@sal-ishi/engine/goals";
import { pickTop, ranked, type Match } from "@sal-ishi/engine/match";
import { byNb, cell } from "@sal-ishi/engine/metrics";
import { tpl } from "@sal-ishi/engine/core";
import type { AgentId, Rules, World } from "@sal-ishi/engine/types";
import { pct, rel } from "@sal-ishi/engine/util";
import { act, useCalc } from "../store";
import { Btn, Icon, Tag } from "../ui/kit";
import { PolicyView } from "./Kpis";

const TABS: [string, string, string][] = [["agents", "הסוכנים", "Workflow"], ["algo", "האלגוריתם", "Calculator"], ["set", "ההגדרות", "SlidersHorizontal"], ["limits", "גבולות ואחריות", "ShieldCheck"]];
const W_NAMES: [keyof Rules["weights"], string][] = [["prevention", "מניעת הידרדרות"], ["motivation", "מה חשוב לאדם"], ["fit", "התאמה לקשיים"], ["social", "ניסיון של אחרים"], ["proximity", "קרבה"]];
const AGENT: Record<AgentId, [string, string]> = { map: ["מיפוי", "Map"], update: ["עדכון", "RefreshCw"], match: ["התאמה", "Sparkles"], motivate: ["מוטיבציה", "Heart"], measure: ["מדידה", "ChartColumn"] };

interface P { w: World; can: boolean }
export function Backstage({ w, tab, can, to }: P & { tab: string; to: (t: string) => void }) {
  // טיוטה אחת לכל הלשוניות: מה שמנסים באלגוריתם עובר להגדרות
  const [r, setR] = useState<Rules>(w.rules);
  const [ver, setVer] = useState(w.rules.version);
  if (ver !== w.rules.version) { setVer(w.rules.version); setR(w.rules); }
  const cur = TABS.some((t) => t[0] === tab) ? tab : "agents";
  return (
    <div className="page">
      <div className="chips" role="group" aria-label="מאחורי הקלעים">{TABS.map(([k, t, i]) => <button type="button" className="chip" key={k} aria-pressed={cur === k} onClick={() => to(k)}><Icon n={i} s={18} />{t}</button>)}</div>
      {cur === "algo" ? <Algo w={w} r={r} setR={setR} save={can ? () => to("set") : null} /> : cur === "set" ? <Settings w={w} can={can} r={r} setR={setR} /> : cur === "limits" ? <Limits /> : <Agents w={w} can={can} />}
    </div>
  );
}

const save = (w: World, rules: Partial<Rules>, what: string) => act({ t: "rules", rules, label: what });
/** הערכים שנשלחים. ההיסטוריה נשמרת במערכת ולא נשלחת */
const values = ({ past: _, version: _v, off, ...r }: Omit<Rules, "version" | "past"> & Partial<Rules>) => ({ ...r, off: off ?? [] });

const STEPS = AGENT_IDS.length + 1;
function Agents({ w, can }: P) {
  const [round, setRound] = useState(0);
  const [step, setStep] = useState(STEPS);
  const [ask, setAsk] = useState<AgentId | null>(null);
  // הסבב מחשב מחדש על הנתונים של הרגע
  const d = useCalc((x) => agents(x), [round]);
  useEffect(() => {
    if (step >= STEPS) return;
    const t = setTimeout(() => setStep(step + 1), 600);
    return () => clearTimeout(t);
  }, [step]);
  const run = () => {
    setRound(round + 1);
    setStep(matchMedia("(prefers-reduced-motion: reduce)").matches ? STEPS : 0);
  };
  const off = w.rules.off ?? [];
  const toggle = (id: AgentId) => {
    const on = off.includes(id);
    save(w, { off: on ? off.filter((x) => x !== id) : [...off, id] }, `סוכן ה${AGENT[id][0]} ${on ? "הופעל" : "כובה"}, גרסה ${w.rules.version + 1}`);
    setAsk(null);
  };
  return (
    <>
      <div className="row sp wrap"><div><h1>חמישה סוכנים ומתזמר</h1><p className="mut">{d.note}</p></div><Btn v="main" big icon="Play" disabled={step < STEPS} onClick={run}>להפעיל סבב</Btn></div>
      <p className="sr" role="status">{round > 0 && step >= STEPS ? "הסבב הסתיים" : ""}</p>
      <ol className="agents">
        {d.list.map((a, i) => (
          <li key={a.id} className={`card pad col${a.off ? " off" : ""}${i === step ? " live" : ""}`}>
            <div className="row sp"><h2 className="row" style={{ gap: 8 }}><span className="ai" aria-hidden><Icon n={AGENT[a.id][1]} /></span>{a.name}</h2>
              {can && <button type="button" role="switch" className="sw" aria-label={`סוכן ה${a.name}`} aria-checked={!a.off} onClick={() => setAsk(ask === a.id ? null : a.id)} />}
              {!can && <Tag tone={a.off ? "amber" : "green"}>{a.off ? "כבוי" : "פועל"}</Tag>}</div>
            {a.from.length > 0 && <p className="sm mut">מקבל נתונים מ: {a.from.map((f) => AGENT[f][0]).join(", ")}</p>}
            {i > step ? <p className="mut">מחכה לתורו</p> : i === step ? <p className="mut">מחשב...</p> : <>
              <p><b>{a.did}</b></p>
              <p>{a.waits}</p>
              {a.blocked && <p className="blocked"><Icon n="TriangleAlert" s={18} />{a.blocked}</p>}
            </>}
            <p className="sm"><span className="mut">מי מחליט:</span> {a.approves}</p>
            <details><summary>איך הוא עובד</summary><dl className="how"><dt>על מה הוא מסתכל</dt><dd>{a.looks}</dd><dt>איך הוא מחליט</dt><dd>{a.how}</dd><dt>מה אסור לו</dt><dd>{a.forbidden}</dd></dl></details>
            {ask === a.id && <div className="ask">
              <p><b>מה ישתנה: </b>{a.off ? `הסוכן יחזור לפעול.` : `${AGENT_EFFECT[a.id]}. אירועי בטיחות, בקשות של אנשים ותשלום מעוכב ממשיכים להופיע.`}</p>
              <div className="row wrap"><Btn v="main" onClick={() => toggle(a.id)}>לשמור כגרסה {w.rules.version + 1}</Btn><Btn onClick={() => setAsk(null)}>לבטל</Btn></div>
            </div>}
          </li>
        ))}
        <li className={`card pad col orch${step === AGENT_IDS.length ? " live" : ""}`}>
          <h2 className="row" style={{ gap: 8 }}><span className="ai" aria-hidden><Icon n="ListOrdered" /></span>המתזמר</h2>
          <p>{step < AGENT_IDS.length ? "מחכה לסוכנים" : step === AGENT_IDS.length ? "מסדר את התור..." : d.orchestrator}</p>
          <p className="sm"><span className="mut">מי מחליט:</span> אדם, בכל פנייה</p>
        </li>
      </ol>
    </>
  );
}

function Algo({ w, r, setR, save: toSettings }: { w: World; r: Rules; setR: (r: Rules) => void; save: (() => void) | null }) {
  const people = useCalc((x) => probe(x));
  const [who, setWho] = useState(0);
  const p = people[who]!;
  const tot = W_NAMES.reduce((a, [k]) => a + r.weights[k], 0);
  const rows = rerank(p.rows, r.weights);
  // הבסיס להשוואה: המשקלות שבתוקף
  const base = p.rows.map((m) => m.s.id);
  const seen = new Set<string>();
  const list = rows.filter((m) => !seen.has(m.s.tpl) && !!seen.add(m.s.tpl));
  const offered = pickTop(rows, 3);
  const others = list.filter((m) => !offered.some((o) => o.s.tpl === m.s.tpl));
  const changed = JSON.stringify(r.weights) !== JSON.stringify(w.rules.weights);
  const moved = (m: Match) => {
    const by = base.indexOf(m.s.id) - rows.indexOf(m);
    return by ? <Tag tone="blue">{by > 0 ? `עלה ${by}` : `ירד ${-by}`}</Tag> : null;
  };
  return (
    <>
      <div><h1>איך מדרגים התאמה</h1><p className="mut">שלוש דמויות לדוגמה שלא קיימות במערכת. שום דבר כאן לא נרשם ולא נכנס למדדים.</p></div>
      <div className="chips" role="group" aria-label="דמות לדוגמה">{people.map((x, i) => <button type="button" className="chip" key={x.id} aria-pressed={who === i} onClick={() => setWho(i)}>{x.name}</button>)}</div>
      <p>{p.about}</p>
      <div className="two">
        <section className="col" aria-label={`שלוש ההצעות: ${p.name}`}>
          <ul className="wlegend">{W_NAMES.map(([k, n]) => <li key={k}><i className={`l-${k}`} aria-hidden />{n}</li>)}</ul>
          <ol className="probe">{offered.map((m, i) => {
            const all = m.layers.reduce((a, l) => a + l.weight, 0) || 1;
            return (
              <li key={m.s.id} className="card pad col">
                <div className="row sp wrap"><b>{i + 1}. {tpl(m.s).name}</b><span className="row" style={{ gap: 6 }}>{moved(m)}{m.block && <Tag tone="amber">{m.block.text}</Tag>}<span className="num">{pct(m.score)}</span></span></div>
                <div className="stackbar" role="img" aria-label={m.layers.map((l) => `${l.name} ${pct((l.score * l.weight) / all)}`).join(", ")}>{m.layers.map((l) => <i key={l.id} className={`l-${l.id}`} style={{ width: `${(l.score * l.weight * 100) / all}%` }} />)}</div>
                <details><summary>למה</summary><ul className="lays">{m.layers.map((l) => <li key={l.id}><i className={`l-${l.id}`} aria-hidden /><b>{l.name}</b><span className="num">{pct(l.score)}</span><span className="sm mut">{l.text}</span></li>)}</ul></details>
              </li>);
          })}</ol>
          {others.length > 0 && <details className="card fold"><summary><h2>עוד {others.length} שלא הוצעו</h2><span className="mut">מוצעת רק אחת מכל תחום</span><Icon n="ChevronDown" /></summary>
            <ol className="pad col">{others.map((m) => <li key={m.s.id} className="row sp wrap"><span>{tpl(m.s).name}</span><span className="row" style={{ gap: 6 }}>{moved(m)}{m.block && <span className="sm mut">{m.block.text}</span>}<span className="num">{pct(m.score)}</span></span></li>)}</ol>
          </details>}
          <p className="sm">{p.out.length ? <><b>סוננו לפני הדירוג: </b>{p.out.map((o) => `${o.name} (${o.why})`).join(", ")}.</> : "שום דבר לא סונן לפני הדירוג."}</p>
        </section>
        <section className="card pad col" style={{ gap: 14 }}>
          <h2>ניסוי במשקלות</h2>
          <p className="sm mut">ניסוי בלבד. הדירוג שבתוקף הוא של גרסה {w.rules.version}.</p>
          {W_NAMES.map(([k, n]) => <label key={k} className="rng"><span className="row sp"><span>{n}</span><b className="num">{pct(r.weights[k] / Math.max(1, tot))}</b></span><input type="range" min={0} max={50} step={5} value={r.weights[k]} onChange={(e) => setR({ ...r, weights: { ...r.weights, [k]: Number(e.target.value) } })} aria-valuetext={pct(r.weights[k] / Math.max(1, tot))} /></label>)}
          {changed && <div className="row wrap">{toSettings && <Btn v="main" onClick={toSettings}>לשמור כגרסה</Btn>}<Btn onClick={() => setR({ ...r, weights: w.rules.weights })}>לחזור לגרסה שבתוקף</Btn></div>}
        </section>
      </div>
    </>
  );
}

function Range({ label, v, set, min, max, step, show, disabled }: { label: string; v: number; set: (n: number) => void; min: number; max: number; step: number; show: string; disabled: boolean }) {
  return <label className="rng"><span className="row sp"><span>{label}</span><b className="num">{show}</b></span><input type="range" disabled={disabled} min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} aria-valuetext={show} /></label>;
}
function Settings({ w, can, r, setR }: P & { r: Rules; setR: (r: Rules) => void }) {
  const dirty = JSON.stringify(values(r)) !== JSON.stringify(values(w.rules));
  const eff = useCalc((x) => {
    if (x.agg || JSON.stringify(values(r)) === JSON.stringify(values(x.rules))) return null;
    const y: World = { ...x, rules: r };
    const ps = x.people.filter((p) => p.nb === "pz");
    let ch = 0;
    const wch = JSON.stringify(r.weights) !== JSON.stringify(x.rules.weights);
    if (wch) for (const p of ps) if (ranked(x, p, true)[0]?.s.tpl !== ranked(y, p, true)[0]?.s.tpl) ch++;
    const a = byNb(x), b = byNb(y);
    const s = (z: typeof a, f: (q: (typeof a)[number]) => number) => z.reduce((t, q) => t + f(q), 0);
    return { ch, wch, n: ps.length, low: [s(a, (q) => q.low), s(b, (q) => q.low)], late: [s(a, (q) => q.late), s(b, (q) => q.late)], over: [a.filter((q) => q.load > x.rules.caseload).length, b.filter((q) => q.load > r.caseload).length] };
  }, [JSON.stringify(values(r))]);
  const log = w.log.filter((l) => l.kind === "decision" || (l.role === "system" && !l.pid)).slice().reverse();
  const tot = W_NAMES.reduce((a, [k]) => a + r.weights[k], 0);
  const off = r.off ?? [];
  const switched = AGENT_IDS.filter((id) => off.includes(id) !== !!w.rules.off?.includes(id));
  const quiet = !!eff && !eff.wch && eff.low[0] === eff.low[1] && eff.late[0] === eff.late[1] && eff.over[0] === eff.over[1];
  return (
    <>
      <div><h1>כללים ובקרה</h1><p className="mut">גרסה {w.rules.version}. כל המלצה בתיק נושאת את מספר הגרסה שלה.{!can && " לקריאה בלבד. שינוי כלל נעשה במטה התוכנית."}</p></div>
      <div className="two">
        <div className="col" style={{ gap: 18 }}>
          <section className="card pad col" style={{ gap: 18 }}>
            <h2>ספים</h2>
            <Range disabled={!can} label="דגל אדום: ניצול נמוך" v={r.redFlag} set={(n) => setR({ ...r, redFlag: n })} min={0.2} max={0.5} step={0.05} show={pct(r.redFlag)} />
            <Range disabled={!can} label="תקן אנשים למלווה" v={r.caseload} set={(n) => setR({ ...r, caseload: n })} min={60} max={100} step={5} show={String(r.caseload)} />
            <Range disabled={!can} label="ימי עבודה לטיפול בפנייה" v={r.sla} set={(n) => setR({ ...r, sla: n })} min={1} max={5} step={1} show={String(r.sla)} />
            <h2>מה משפיע על הדירוג</h2>
            {W_NAMES.map(([k, n]) => <Range disabled={!can} key={k} label={n} v={r.weights[k]} set={(x) => setR({ ...r, weights: { ...r.weights, [k]: x } })} min={0} max={50} step={5} show={pct(r.weights[k] / Math.max(1, tot))} />)}
            <label className="row sp"><span>לדרג לפי התמדה של אנשים עם אותו קושי</span>{can ? <button type="button" role="switch" className="sw" aria-label="לדרג לפי התמדה של אנשים עם אותו קושי" aria-checked={r.learn} onClick={() => setR({ ...r, learn: !r.learn })} /> : <Tag tone={r.learn ? "green" : "blue"}>{r.learn ? "פועל" : "כבוי"}</Tag>}</label>
            <h2>הסוכנים</h2>
            <ul className="col">{AGENT_IDS.map((id) => <li key={id} className="row sp"><span>{AGENT[id][0]}</span>{can ? <button type="button" role="switch" className="sw" aria-label={`להפעיל את סוכן ה${AGENT[id][0]}`} aria-checked={!off.includes(id)} onClick={() => setR({ ...r, off: off.includes(id) ? off.filter((x) => x !== id) : [...off, id] })} /> : <Tag tone={off.includes(id) ? "amber" : "green"}>{off.includes(id) ? "כבוי" : "פועל"}</Tag>}</li>)}</ul>
            {can && dirty && (
              <div className="ask" style={{ background: "var(--tint)" }} role="status">
                <h3>מה ישתנה אם שומרים</h3>
                <ul className="facts">
                  {eff?.wch && <li><Icon n="Shuffle" /><span>{eff.ch ? `ל-${cell(eff.ch)} מתוך ${eff.n} אנשים בפסגת זאב תשתנה ההמלצה הראשונה` : "ההמלצה הראשונה לא משתנה לאף אחד בפסגת זאב"}</span></li>}
                  {eff && eff.low[0] !== eff.low[1] && <li><Icon n="Flag" /><span>דגל אדום: מ-{cell(eff.low[0]!)} ל-{cell(eff.low[1]!)} אנשים</span></li>}
                  {eff && eff.late[0] !== eff.late[1] && <li><Icon n="Clock" /><span>פניות באיחור: מ-{cell(eff.late[0]!)} ל-{cell(eff.late[1]!)}</span></li>}
                  {eff && eff.over[0] !== eff.over[1] && <li><Icon n="Users" /><span>שכונות מעל התקן: מ-{eff.over[0]} ל-{eff.over[1]}</span></li>}
                  {switched.map((id) => <li key={id}><Icon n="Power" /><span>{off.includes(id) ? `סוכן ה${AGENT[id][0]} יכבה: ${AGENT_EFFECT[id]}` : `סוכן ה${AGENT[id][0]} יחזור לפעול`}</span></li>)}
                  {quiet && !switched.length && <li><Icon n="Info" /><span>{r.learn !== w.rules.learn ? `הדירוג ישתנה לאנשים עם קושי ידוע, כשיש לפחות 10 אנשים להשוואה` : "אין השפעה על המצב הנוכחי"}</span></li>}
                  {!eff && <li><Icon n="Info" /><span>{diffText(w.rules, r)}</span></li>}
                </ul>
                <p className="sm mut">השמירה יוצרת גרסה חדשה, ואפשר לחזור ממנה.</p>
                <div className="row wrap"><Btn v="main" onClick={() => save(w, values(r), `עודכנו הכללים, גרסה ${w.rules.version + 1}: ${diffText(w.rules, r)}`)}>לשמור כגרסה {w.rules.version + 1}</Btn><Btn onClick={() => setR(w.rules)}>לבטל</Btn></div>
              </div>
            )}
          </section>
          <PolicyView w={w} can={can} />
        </div>
        <div className="col" style={{ gap: 18 }}>
          <section className="card pad col">
            <h2>גרסאות קודמות</h2>
            {w.rules.past?.length ? <ul className="col">{w.rules.past.slice().reverse().slice(0, 6).map((x) => (
              <li key={x.version} className="row sp wrap"><span className="grow"><b>גרסה {x.version}</b> <span className="sm mut">הוחלפה {rel(x.day, w.day)}. {x.label}</span></span>
                {can && <Btn onClick={() => save(w, values(x.rules), `חזרה לגרסה ${x.version}, כגרסה ${w.rules.version + 1}`)}>לחזור לגרסה {x.version}</Btn>}</li>))}</ul> : <p className="mut">עוד לא היה שינוי.</p>}
          </section>
          <section className="card pad col">
            <h2>יומן החלטות</h2>
            {log.length ? <ol className="tl">{log.slice(0, 12).map((l, i) => <li key={i}><time>{rel(l.day, w.day)}</time><span>{l.text} <span className="sm mut">{l.who}</span></span></li>)}</ol> : <p className="mut">עוד לא התקבלו החלטות. כל החלטה תירשם כאן.</p>}
          </section>
          <section className="card pad col">
            <h2>מי רואה מה</h2>
            <div className="xs" tabIndex={0} role="region" aria-label="מי רואה מה"><table className="tb"><thead><tr><th>מידע</th><th>אזרח</th><th>מלווה</th><th>מפעיל</th><th>מטה</th></tr></thead><tbody>
              {([["שם ופרטים", "שלו", "אנשיה", "שם פרטי בלבד", "לא"], ["מטרות וקשיים", "שלו", "אנשיה", "לא", "מצטבר"], ["הנחיה להימנע מפעילות", "שלו", "אנשיה", "לא", "לא"], ["נוכחות", "שלו", "אנשיה", "בקבוצה שלו", "מצטבר"], ["מי צפה בתיק", "כן", "לא", "לא", "לא"], ["שינוי כללים", "לא", "לא", "לא", "כן, נרשם"]] as string[][]).map((x) => <tr key={x[0]}>{x.map((c, i) => i ? <td key={i} className={c === "לא" ? "mut" : ""}>{c}</td> : <th scope="row" key={i} style={{ color: "var(--ink)" }}>{c}</th>)}</tr>)}
            </tbody></table></div>
          </section>
        </div>
      </div>
    </>
  );
}
function diffText(a: Rules, b: Rules) {
  const o: string[] = [];
  if (a.redFlag !== b.redFlag) o.push(`דגל אדום ${pct(a.redFlag)} ל-${pct(b.redFlag)}`);
  if (a.caseload !== b.caseload) o.push(`תקן ${a.caseload} ל-${b.caseload}`);
  if (a.sla !== b.sla) o.push(`ימי טיפול ${a.sla} ל-${b.sla}`);
  for (const [k, n] of W_NAMES) if (a.weights[k] !== b.weights[k]) o.push(`${n} ${a.weights[k]} ל-${b.weights[k]}`);
  if (a.learn !== b.learn) o.push(b.learn ? "דירוג לפי קושי הופעל" : "דירוג לפי קושי כובה");
  for (const id of AGENT_IDS) if (!!a.off?.includes(id) !== !!b.off?.includes(id)) o.push(`סוכן ה${AGENT[id][0]} ${b.off?.includes(id) ? "כובה" : "הופעל"}`);
  return o.join(", ");
}

const GROUPS: Group[] = ["מה לא נעשה לבד", "מי מחליט", "על מה לא מסתכלים", "איך בודקים"];
function Limits() {
  return (
    <>
      <div><h1>גבולות ואחריות</h1><p className="mut">כל שורה כאן היא כלל שפועל במערכת ונבדק בבדיקה אוטומטית.</p></div>
      <div className="two">{GROUPS.map((g) => (
        <section key={g} className="card pad col"><h2>{g}</h2><ul className="facts">{LIMITS.filter((l) => l.group === g).map((l) => <li key={l.id}><Icon n="ShieldCheck" /><span>{l.text}</span></li>)}</ul></section>
      ))}</div>
    </>
  );
}
