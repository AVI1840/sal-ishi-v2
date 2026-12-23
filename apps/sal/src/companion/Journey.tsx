import { useState } from "react";
import { person, say } from "@sal-ishi/engine/core";
import { backAt, CARE, careNow, CONTACT, MINUTES, regress, ROUTE, slipping, spans, STAGE, stageOf, suggestStage, trendOf } from "@sal-ishi/engine/care";
import { canLight } from "@sal-ishi/engine/policy";
import type { ContactK, Person, StageN, World } from "@sal-ishi/engine/types";
import { ago, dm, date, monthStart, monthEnd, MONTHS, pct } from "@sal-ishi/engine/util";
import { act, useCalc } from "../store";
import { Btn, Icon, Sheet, Tag } from "../ui/kit";

const TREND = { up: ["green", "התקדמות"], same: ["", "יציב"], down: ["amber", "נסיגה"] } as const;

/** ציר הזמן של האדם: שלב למעלה, רמת הליווי למטה, ונקודה בכל מדידה. הזמן מתקדם ימינה, כמו בשאר הגרפים */
function Path({ w, p }: { w: World; p: Person }) {
  const a = p.joined, z = Math.max(w.day, a + 1);
  const X = (d: number) => ((Math.min(z, Math.max(a, d)) - a) / (z - a)) * 100;
  const st = p.stages ?? [];
  const sp = spans(w, p);
  const months: number[] = [];
  for (let d = monthEnd(a); d < z; d = monthEnd(d)) months.push(d);
  const step = Math.ceil(months.length / 5);
  const said = `${st.length ? `שלבים: ${st.map((s) => `${s.n} ב-${dm(s.day)}`).join(", ")}. ` : ""}ליווי: ${sp.map((s) => `${CARE[s.k].name} מ-${dm(s.from)}`).join(", ")}. ${p.meas.length} מדידות.`;
  return (
    <div className="path" role="img" aria-label={said}>
      <div className="pl" dir="ltr">
        <div className="ps">
          {([4, 3, 2, 1] as const).map((n) => <span key={n} className="pr" style={{ bottom: `${(n - 1) * 25}%` }}><small>{n}</small></span>)}
          {st.map((s, i) => { const e = st[i + 1]?.day ?? z; return <i key={s.day} className={`pb s${s.n}`} style={{ left: `${X(s.day)}%`, width: `${Math.max(1.5, X(e) - X(s.day))}%`, height: `${s.n * 25}%` }}>{X(e) - X(s.day) > 17 && <b dir="rtl">{STAGE[s.n].name}</b>}</i>; })}
          {p.meas.map((m) => <i key={m.day} className="pm" style={{ left: `${X(m.day)}%` }} />)}
        </div>
        <div className="pc">{sp.map((s) => <i key={s.from + s.k} className={s.k} style={{ width: `${X(s.to) - X(s.from)}%` }}>{X(s.to) - X(s.from) > 14 && <b dir="rtl">{X(s.to) - X(s.from) > 32 ? CARE[s.k].name : CARE[s.k].name.replace("ליווי ", "")}</b>}</i>)}</div>
        <div className="px">{months.filter((_, i) => i % step === 0).map((d) => <span key={d} style={X(monthStart(d)) > 88 ? { right: 0 } : { left: `${X(monthStart(d))}%` }} dir="rtl">{MONTHS[date(d).getUTCMonth()]}</span>)}</div>
      </div>
      <div className="sm mut row wrap" style={{ gap: 14 }}><span className="row" style={{ gap: 5 }}><i className="k s3" />שלב</span><span className="row" style={{ gap: 5 }}><i className="k full" />ליווי מלא</span><span className="row" style={{ gap: 5 }}><i className="k light" />מצומצם</span><span className="row" style={{ gap: 5 }}><i className="k m" />מדידה</span></div>
    </div>
  );
}

/** רמת הליווי והשלב של האדם, לאורך זמן */
export function Journey({ w, p }: { w: World; p: Person }) {
  const [o, setO] = useState<"" | "care" | "stage" | "time">("");
  const c = useCalc((x) => { const q = person(x, p.id); return q ? { sug: suggestStage(x, q), back: regress(x, q), low: slipping(x, q) } : null; }, [p.id]);
  if (!c) return null;
  const s = stageOf(p);
  const t = trendOf(p);
  const last = p.care?.at(-1);
  const now = careNow(p);
  const today = (p.work ?? []).filter((x) => x[0] === w.day);
  const hist = [...(p.care ?? []).map((x) => ({ day: x.day, t: CARE[x.k].name, s: `${x.why}. ${x.by}` })), ...(p.stages ?? []).map((x) => ({ day: x.day, t: `שלב ${x.n}, ${STAGE[x.n].name}`, s: `${x.sug !== x.n ? `המערכת הציעה ${x.sug}. ` : ""}${x.note ? `${x.note}. ` : ""}${x.by}` })), { day: p.joined, t: CARE.full.name, s: "תחילת הדרך. כולם מתחילים בליווי מלא" }].sort((x, y) => y.day - x.day);
  return (
    <section className="card pad col" aria-label="הליווי וההתקדמות">
      <div className="row sp wrap"><h2>הליווי וההתקדמות</h2>{p.route && <span className="sm mut">מסלול הניסוי: {ROUTE[p.route.id].name}</span>}</div>
      <Path w={w} p={p} />
      <div className="two jn">
        <div className="col" style={{ gap: 8 }}>
          <div className="row wrap"><b>{CARE[now].name}</b>{c.low && <Tag tone="amber">השימוש מתחת ל-{pct(backAt(w))}</Tag>}</div>
          <p className="sm mut">{last ? `מאז ${dm(p.track?.from ?? last.day)}. ${last.why}. ${last.by}` : `מאז ההצטרפות, ${dm(p.joined)}`}{p.track?.until ? `. עד ${dm(p.track.until)}` : ""}{now === "light" ? `. שיחה כל ${w.rules.policy.lightEvery} ימים` : ""}</p>
          <div><Btn onClick={() => setO("care")}>לבחון את רמת הליווי</Btn></div>
        </div>
        <div className="col" style={{ gap: 8 }}>
          <div className="row wrap"><b>{s ? `שלב ${s.n}, ${STAGE[s.n].name}` : "עוד לא נקבע שלב"}</b>{t && !c.back && <Tag tone={TREND[t][0]}>{TREND[t][1]}</Tag>}{s?.lead && <Tag tone="blue">מוביל</Tag>}{c.back && <Tag tone="amber">סימן לנסיגה</Tag>}</div>
          <p className="sm mut">{s ? `אושר ${ago(w.day - s.day)}. ` : ""}ההצעה היום: שלב {c.sug.n}. {c.sug.why.join(". ")}</p>
          <div className="row wrap">{(!s || s.n !== c.sug.n || (w.rules.policy.stageEvery !== null && w.day - s.day >= w.rules.policy.stageEvery)) && <Btn v="main" onClick={() => act({ t: "stage", pid: p.id, n: c.sug.n, lead: s?.lead })}>לאשר שלב {c.sug.n}</Btn>}<Btn onClick={() => setO("stage")}>{s ? "לעדכן שלב" : "לבחור שלב אחר"}</Btn></div>
        </div>
      </div>
      <div className="row wrap sp"><span className="sm mut">{today.length ? `זמן ליווי היום: ${today.map((x) => `${CONTACT[x[1]]} ${x[2]} דקות`).join(", ")}` : "עוד לא נרשם זמן ליווי היום"}</span><Btn v="quiet" icon="Timer" onClick={() => setO("time")}>לרשום זמן</Btn></div>
      <details><summary className="lnk" style={{ cursor: "pointer" }}>כל ההיסטוריה ({hist.length})</summary><ol className="tl" style={{ marginTop: 8 }}>{hist.map((h, i) => <li key={i}><time>{dm(h.day)}</time><span><b>{h.t}</b> <span className="mut sm">{h.s}</span></span></li>)}</ol></details>
      {o === "care" && <CareSheet w={w} p={p} close={() => setO("")} />}
      {o === "stage" && <StageSheet w={w} p={p} sug={c.sug} close={() => setO("")} />}
      {o === "time" && <Sheet title="זמן ליווי" onClose={() => setO("")}><Time w={w} p={p} done={() => setO("")} /></Sheet>}
    </section>
  );
}

/** ההחלטה על רמת הליווי, עם סיבה. גם החלטה להישאר נרשמת */
export function CareSheet({ w, p, close }: { w: World; p: Person; close: () => void }) {
  const now = careNow(p);
  const low = useCalc((x) => slipping(x, person(x, p.id)), [p.id]);
  const [k, setK] = useState<"full" | "light">(now === "light" ? (low ? "full" : "light") : now === "pause" ? "full" : p.route?.id === "step" && canLight(w, p) ? "light" : "full");
  const [why, setWhy] = useState("");
  const from = p.joined + w.rules.policy.lightAfter;
  const stop = k === "light" && now !== "light" && !canLight(w, p);
  const picks = k === "full" ? (now === "full" ? ["עוד צריך קשר שוטף", "השימוש עוד לא יציב", "לבקשת האדם"] : ["השימוש ירד", "שינוי במצב", "לבקשת האדם"]) : now === "light" ? ["הירידה זמנית", "האדם מסתדר"] : ["לבקשת האדם", ...(p.route?.id === "step" ? ["לפי מסלול הניסוי"] : []), "שגרה יציבה"];
  return (
    <Sheet title="רמת הליווי" onClose={close} foot={<><Btn v="main" big wide disabled={stop || !why.trim()} onClick={() => { act({ t: "track", pid: p.id, k, why: why.trim() }); close(); }}>{k === now ? `להישאר ב${CARE[k].name}` : `לעבור ל${CARE[k].name}`}</Btn>{stop && <span role="status" className="sm mut">אפשרי מ-{dm(from)}, אחרי תקופת הליווי המלא</span>}</>}>
      <div className="col">
        <div className="col" role="radiogroup" aria-label="רמת הליווי" style={{ gap: 8 }}>{(["full", "light"] as const).map((x) => <button type="button" role="radio" key={x} aria-checked={k === x} className="opt" onClick={() => { setK(x); setWhy(""); }}><i className="k">{k === x && <Icon n="Check" s={14} />}</i><b>{CARE[x].name}{x === now ? ", כמו היום" : ""}</b><span>{CARE[x].about}</span></button>)}</div>
        {p.route?.id === "full" && k === "light" && now !== "light" && <p className="sm">במסלול הזה הליווי המלא נמשך. מעבר עכשיו הוא רק לבקשת האדם, והוא נספר כחריגה מהמסלול.</p>}
        <div className="chips" role="group" aria-label="סיבה">{picks.map((x) => <button type="button" className="chip" key={x} aria-pressed={why === x} onClick={() => setWhy(x)}>{x}</button>)}</div>
        <label className="col" style={{ gap: 6 }}><b>סיבה</b><input type="text" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      </div>
    </Sheet>
  );
}
function StageSheet({ w, p, sug, close }: { w: World; p: Person; sug: { n: StageN; why: string[] }; close: () => void }) {
  const s = stageOf(p);
  const [n, setN] = useState<StageN>(s?.n ?? sug.n);
  const [lead, setLead] = useState(!!s?.lead);
  const [note, setNote] = useState("");
  return (
    <Sheet title="שלב ההתפתחות" onClose={close} foot={<Btn v="main" big wide onClick={() => { act({ t: "stage", pid: p.id, n, lead, note }); close(); }}>לאשר שלב {n}</Btn>}>
      <div className="col">
        <p className="mut">השלב הוא ההערכה שלך, והוא כלי עבודה. הוא לא משנה את רמת הליווי ולא מודד תוצאה.</p>
        <div className="col" role="radiogroup" aria-label="שלב" style={{ gap: 8 }}>{([1, 2, 3, 4] as const).map((x) => <button type="button" role="radio" key={x} aria-checked={n === x} className="opt" onClick={() => setN(x)}><i className="k">{n === x && <Icon n="Check" s={14} />}</i><b>{x}. {STAGE[x].name}</b><span>{STAGE[x].about}{x === sug.n && <><br /><em className="pf" style={{ fontStyle: "normal" }}>ההצעה של המערכת: {sug.why.join(". ")}</em></>}</span></button>)}</div>
        <button type="button" role="checkbox" aria-checked={lead} className="opt sq" onClick={() => setLead(!lead)}><i className="k">{lead && <Icon n="Check" s={14} />}</i><b>{say(p, "מוביל או מתנדב", "מובילה או מתנדבת")}</b><span>תגית נוספת. היא לא שלב, ולא תנאי להצלחה.</span></button>
        <label className="col" style={{ gap: 6 }}><b>הערה, אם צריך</b><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <p className="sm mut">גרסת כללים {w.rules.version}</p>
      </div>
    </Sheet>
  );
}
/** רישום בלחיצה אחת: דקות. סוג הקשר כבר מסומן */
export function Time({ w, p, done }: { w: World; p: Person; done?: () => void }) {
  const got = (p.work ?? []).filter((x) => x[0] === w.day);
  const [k, setK] = useState<ContactK>(got.at(-1)?.[1] ?? "call");
  const cur = got.find((x) => x[1] === k)?.[2];
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="chips" role="group" aria-label="סוג הקשר">{(Object.keys(CONTACT) as ContactK[]).map((x) => <button type="button" className="chip" key={x} aria-pressed={k === x} onClick={() => setK(x)}>{CONTACT[x]}</button>)}</div>
      <div className="chips" role="group" aria-label="כמה דקות">{MINUTES.map((m) => <button type="button" className="chip num" key={m} aria-pressed={cur === m} onClick={() => { act({ t: "spent", pid: p.id, k, min: m }); done?.(); }}>{m === 60 ? "שעה" : `${m} דק׳`}</button>)}</div>
      <p className="sm mut" role="status">{cur ? `נרשם: ${CONTACT[k]}, ${cur} דקות. לחיצה אחרת מתקנת.` : "לחיצה אחת, וזה נשמר."}</p>
    </div>
  );
}
