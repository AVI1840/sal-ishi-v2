import { useState, useEffect, useRef } from "react";
import { happened, rosterOn, session } from "@sal-ishi/engine/attendance";
import { REPORT_DAYS } from "@sal-ishi/engine/checks";
import { full, priceOf, runs, sessions, slot, tpl } from "@sal-ishi/engine/core";
import { CASE, CASE_IDS, orders } from "@sal-ishi/engine/fit";
import { provPay } from "@sal-ishi/engine/ops";
import { myProv } from "../me";
import type { CaseId, Service, World } from "@sal-ishi/engine/types";
import { DOW, date, dm, monthName, monthStart, MONTHS, num, rel, wd } from "@sal-ishi/engine/util";
import { act, useCalc, useWorld } from "../store";
import { Attendance, type Mode } from "../ui/Attendance";
import { Btn, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Shell } from "../ui/Shell";

const inNb = (w: World) => w.services.filter((s) => runs(w, s) && s.hour);

export function Provider({ view }: { view: string }) {
  const w = useWorld();
  // קודם המפגש הקרוב לשעה הנוכחית
  const now = new Date(), t = now.getHours() + now.getMinutes() / 60;
  const today = inNb(w).filter((s) => happened(s, w.day)).sort((a, b) => Math.abs(slot(a) - t) - Math.abs(slot(b) - t));
  const me = myProv();
  return (
    <Shell base="provider" cur={view || "today"} who={{ name: me, role: "מפעיל שירות", first: me || "מ", last: "" }} items={[["today", "מפגשים היום", "ClipboardCheck"], ["pay", "תשלום", "Receipt"]]} foot="רק הקבוצות שלך. בלי מידע על קשיים או בריאות.">
      <div className="page">
        {view === "pay" ? <Pay w={w} me={me} /> : <Today w={w} xs={today.filter((s) => s.provider === me)} me={me} />}
      </div>
    </Shell>
  );
}
function Today({ w, xs, me }: { w: World; xs: Service[]; me: string }) {
  const next = [1, 2, 3, 4, 5, 6].map((k) => w.day + k).find((d) => inNb(w).some((s) => s.provider === me && s.days.includes(wd(d))));
  return (
    <>
      <h1>יום {DOW[wd(w.day)]}, {date(w.day).getUTCDate()} ב{MONTHS[date(w.day).getUTCMonth()]}</h1>
      {xs.length ? xs.map((s) => <Roll key={s.id + w.day} w={w} s={s} />) : <Empty icon="CalendarOff" title="אין מפגשים היום">{next ? `המפגש הבא ${rel(next, w.day)}.` : "אין מפגשים בשבוע הקרוב."}</Empty>}
      <Earlier w={w} me={me} />
      <Orders w={w} me={me} />
      <Ahead w={w} me={me} />
    </>
  );
}
/** מוצרים וביקורי בית שהוזמנו. נקודות ותשלום רק אחרי אישור אספקה */
function Orders({ w, me }: { w: World; me: string }) {
  const xs = orders(w, (s) => s.provider === me);
  if (!xs.length) return null;
  return (
    <section className="col">
      <h2>מחכים לאספקה <span className="mut num">{xs.length}</span></h2>
      <ul className="card jobs">{xs.map(({ p, e, s }) => <li key={e.id}><span className="ji"><Icon n="PackageOpen" /></span><div><b>{tpl(s).name}, {full(p)}</b><p className="mut">הוזמן {rel(e.order!, w.day)}. התשלום נרשם רק אחרי האספקה.</p></div><div className="ja"><Btn v="main" onClick={() => act({ t: "deliver", pid: p.id, eid: e.id, role: "provider" })}>סופק</Btn></div></li>)}</ul>
    </section>
  );
}
/** השבוע הקרוב: לבטל מפגש מראש, או לדווח על אירוע בקבוצה */
function Ahead({ w, me }: { w: World; me: string }) {
  const [o, setO] = useState<{ s: Service; d: number } | null>(null);
  const [rep, setRep] = useState<Service | null>(null);
  const [k, setK] = useState<CaseId | null>(null);
  const mine = inNb(w).filter((s) => s.provider === me);
  const xs = mine.flatMap((s) => sessions(s, w.day + 1, w.day + 8).map((d) => ({ s, d }))).sort((a, b) => a.d - b.d || a.s.hour.localeCompare(b.s.hour));
  return (
    <details className="card fold"><summary><h2>השבוע הקרוב</h2><span className="mut">{xs.length} מפגשים. ביטול מראש ודיווח על אירוע</span><Icon n="ChevronDown" /></summary>
      <div className="pad col">
        <ul className="wk mine">{xs.map(({ s, d }) => <li key={s.id + d}><span><b>{tpl(s).name}</b><br /><span className="sm mut">{rel(d, w.day)} ב-{s.hour}. {s.taken} רשומים</span></span><Btn v="quiet" onClick={() => setO({ s, d })} aria-label={`לבטל ${tpl(s).name} ${rel(d, w.day)}`}>לבטל</Btn></li>)}</ul>
        {mine[0] && <div><Btn icon="TriangleAlert" onClick={() => { setRep(mine[0]!); setK(null); }}>לדווח על אירוע</Btn></div>}
      </div>
      {o && <Sheet title={`לבטל את ${tpl(o.s).name}`} onClose={() => setO(null)} foot={<Btn v="main" big wide onClick={() => { act({ t: "svcoff", svc: o.s.id, day: o.d, role: "provider" }); setO(null); }}>לבטל ולהודיע ל-{o.s.taken} הרשומים</Btn>}><p>{rel(o.d, w.day)} ב-{o.s.hour}. הנקודות נשארות אצל האנשים, ועל המפגש לא משולם. ביטולים חוזרים מגיעים לרכז.</p></Sheet>}
      {rep && <Sheet title="לדווח על אירוע" onClose={() => setRep(null)} foot={<Btn v="main" big wide disabled={!k} onClick={() => { act({ t: "case", nb: rep.nb, svc: rep.id, k: k!, role: "provider" }); setRep(null); }}>לשלוח לרכז</Btn>}>
        <div className="col"><label className="col" style={{ gap: 6 }}><b>באיזו קבוצה</b><select value={rep.id} onChange={(e) => setRep(mine.find((s) => s.id === e.target.value)!)}>{mine.map((s) => <option key={s.id} value={s.id}>{tpl(s).name}, {s.hour}</option>)}</select></label>
          <div className="col" role="radiogroup" aria-label="מה קרה" style={{ gap: 8 }}>{CASE_IDS.map((x) => <button type="button" role="radio" key={x} aria-checked={k === x} className="opt" onClick={() => setK(x)}><i className="k">{k === x && <Icon n="Check" s={14} />}</i><b>{CASE[x].name}</b></button>)}</div>
          <p className="sm mut">בסכנה מיידית מתקשרים קודם למוקד החירום. הרכז יתקשר לפרטים, ושמות לא נרשמים כאן.</p></div>
      </Sheet>}
    </details>
  );
}
function Roll({ w, s }: { w: World; s: Service }) {
  const r = session(w, s.id, w.day);
  const [fix, setFix] = useState(false);
  const [sent, setSent] = useState(false);
  const card = useRef<HTMLElement>(null);
  // אחרי שליחה הכרטיס מתקצר. נשארים עליו, כדי לראות מה נשמר
  useEffect(() => { if (sent && r) card.current?.scrollIntoView({ block: "center" }); }, [sent, r?.rev]);
  const n = rosterOn(w, s.id, w.day).length;
  return (
    <section className="card pad col" ref={card}>
      <div className="row sp wrap"><div><h2>{tpl(s).name}, {s.hour}</h2><p className="mut">{w.nbs.length > 1 ? `${w.nbs.find((x) => x.id === s.nb)?.name}, ` : ""}{s.place}. {n} רשומים.</p></div>{r && <Tag tone="green">דווח</Tag>}</div>
      {!r ? <Attendance w={w} svc={s.id} day={w.day} mode="report" done={() => setSent(true)} /> : fix ? <Attendance key={r.rev} w={w} svc={s.id} day={w.day} mode="fix" done={() => { setFix(false); setSent(true); }} />
        : <div className="row sp wrap"><p><b>נשמר: {r.came.length} הגיעו</b>{r.guests > 0 && (r.guests === 1 ? ", אורח אחד" : `, ${r.guests} אורחים`)}. מי שלא הגיע פעמיים ברצף עובר אוטומטית למלווה.</p><Btn icon="Pencil" onClick={() => setFix(true)}>לתקן</Btn></div>}
    </section>
  );
}
/** השבוע שעבר: דיווח שעוד אפשר לשלוח, ובקשת תיקון למה שננעל */
function Earlier({ w, me }: { w: World; me: string }) {
  const [o, setO] = useState<{ s: Service; d: number; mode: Mode } | null>(null);
  const mine = w.services.filter((s) => s.provider === me && s.hour);
  const xs = mine.flatMap((s) => [1, 2, 3, 4, 5, 6, 7].map((k) => w.day - k).filter((d) => happened(s, d) && rosterOn(w, s.id, d).length > 0).map((d) => ({ s, d }))).sort((a, b) => b.d - a.d || a.s.hour.localeCompare(b.s.hour));
  if (!xs.length) return null;
  const open = xs.filter(({ s, d }) => !session(w, s.id, d)).length;
  return (
    <details className="card fold" open={open > 0}><summary><h2>מפגשים קודמים</h2><span className="mut">{open ? `${open} בלי דיווח` : "הכול דווח"}</span><Icon n="ChevronDown" /></summary>
      <ul className="pad sessions">{xs.map(({ s, d }) => {
        const r = session(w, s.id, d);
        const ask = [...(w.ops.asks ?? [])].reverse().find((x) => x.svc === s.id && x.day === d);
        const can = !r && w.day - d <= REPORT_DAYS;
        return (
          <li key={s.id + d}><span><b>{tpl(s).name}, {DOW[wd(d)]} {dm(d)}</b><br /><span className="sm mut">{r ? `${r.came.length} הגיעו` : "לא דווח"}{ask?.st === "open" ? ". הבקשה מחכה לרכזת" : ask?.st === "no" ? `. הבקשה נדחתה: ${ask.answer}` : ask?.st === "ok" ? ". התיקון אושר" : ""}</span></span>
            {ask?.st !== "open" && <Btn v={can ? "main" : "quiet"} onClick={() => setO({ s, d, mode: can ? "report" : "ask" })}>{can ? "לדווח" : r ? "לבקש תיקון" : "לבקש לדווח"}</Btn>}</li>
        );
      })}</ul>
      {o && <Sheet title={`${tpl(o.s).name}, ${dm(o.d)}`} onClose={() => setO(null)}><Attendance w={w} svc={o.s.id} day={o.d} mode={o.mode} done={() => setO(null)} /></Sheet>}
    </details>
  );
}
function Pay({ w, me }: { w: World; me: string }) {
  const cur = monthStart(w.day);
  const prev = monthStart(cur - 1);
  const [m, setM] = useState(cur);
  const [late, setLate] = useState<{ s: Service; d: number } | null>(null);
  const r0 = useCalc((x) => provPay(x, me, m), [me, m]);
  const rows = r0.lines.flatMap((l) => { const s = w.services.find((x) => x.id === l.id); return s ? [{ s, c: l.came, m: l.missed, sum: l.sum }] : []; });
  const tot = rows.reduce((a, r) => a + r.sum, 0);
  const pd = r0.paid;
  const st = pd ? (pd.st === "paid" ? `שולם, אסמכתה ${pd.ref}` : pd.st === "failed" ? "ההעברה חזרה, בטיפול הבקרה" : `אושר ב-${dm(pd.day)}, בדרך לתשלום`) : m === cur ? "החודש עוד פתוח" : r0.gaps ? `מעוכב: חסר דיווח על ${r0.gaps === 1 ? "מפגש אחד" : `${r0.gaps} מפגשים`}` : "מחכה לאישור הבקרה";
  return (
    <>
      <div className="row sp wrap"><div><h1>{num(r0.due)} ₪ {m === cur ? "עד היום ב" : "ב"}{MONTHS[date(m).getUTCMonth()]}</h1><p className="mut">{st}. התשלום לפי נוכחות שדווחה, במחיר המלא.</p></div><div className="chips" role="group" aria-label="חודש">{[prev, cur].map((x) => <button type="button" className="chip" key={x} aria-pressed={m === x} onClick={() => setM(x)}>{monthName(x)}</button>)}</div></div>
      {(r0.missing?.length ?? 0) > 0 && <ul className="card pad sessions">{r0.missing.map(({ svc, day }) => {
        const s = w.services.find((x) => x.id === svc);
        const ask = [...(w.ops.asks ?? [])].reverse().find((x) => x.svc === svc && x.day === day);
        return s && <li key={svc + day}><span><b>{tpl(s).name}, {DOW[wd(day)]} {dm(day)}</b><br /><span className="sm mut">לא דווח{ask?.st === "open" ? ". הבקשה מחכה לרכזת" : ask?.st === "no" ? `. הבקשה נדחתה: ${ask.answer}` : ""}</span></span>
          {ask?.st !== "open" && <Btn onClick={() => setLate({ s, d: day })}>{w.day - day <= REPORT_DAYS ? "לדווח" : "לבקש לדווח"}</Btn>}</li>;
      })}</ul>}
      {late && <Sheet title={`${tpl(late.s).name}, ${dm(late.d)}`} onClose={() => setLate(null)}><Attendance w={w} svc={late.s.id} day={late.d} mode={w.day - late.d <= REPORT_DAYS ? "report" : "ask"} done={() => setLate(null)} /></Sheet>}
      <div className="card xs"><table className="tb"><thead><tr><th>שירות</th><th>הגעות</th><th>אי הגעות</th><th>מחיר</th><th>סכום</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.s.id}><td><b>{tpl(r.s).name}</b><div className="sm mut">{r.s.hour ? `${r.s.days.map((d) => DOW[d]).join(", ")} ${r.s.hour}` : "ביקור אחד"}</div></td><td className="num">{num(r.c)}</td><td className="num">{num(r.m)}</td><td className="num">{priceOf(r.s)}</td><td className="num"><b>{num(r.sum)}</b></td></tr>)}
      </tbody></table></div>
      {(r0.held?.length ?? 0) > 0 && <p className="card pad" role="status">{num(r0.held.reduce((a, x) => a + x.sum, 0))} ₪ מעוכבים בבדיקה: {r0.held.map((x) => `${tpl(w.services.find((s) => s.id === x.svc)!).short} ב-${dm(x.day)}`).join(", ")}. הרכז בודק את הנוכחות. אם היא נכונה, הסכום עובר לתשלום.</p>}
      {(r0.adj.length > 0 || r0.excluded > 0) && <ul className="card pad sessions">
        <li><span>מפגשים בחודש</span><b className="num">{num(tot)} ₪</b></li>
        {r0.adj.map((x) => <li key={x.id}><span>תיקון מ{monthName(x.month)}{x.svc ? `, מפגש ב-${dm(x.day)}` : ", יתרה שעברה"}</span><b className="num">{num(x.sum)} ₪</b></li>)}
        {r0.excluded > 0 && <li><span>מחוץ לתקופת ההסכם, לא משולם: {r0.outside.map((x) => dm(x.day)).join(", ")}</span><b className="num">{num(r0.excluded)} ₪</b></li>}
      </ul>}
    </>
  );
}
