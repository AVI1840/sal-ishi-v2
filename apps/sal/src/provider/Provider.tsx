import { useState, useEffect, useRef } from "react";
import { happened, rosterOn, session } from "@sal-ishi/engine/attendance";
import { REPORT_DAYS } from "@sal-ishi/engine/checks";
import { full, priceOf, runs, sessions, slot, tpl } from "@sal-ishi/engine/core";
import { CASE, CASE_IDS, orders } from "@sal-ishi/engine/fit";
import { provPay } from "@sal-ishi/engine/ops";
import { dayOf, mine as mineOf, offers, payFlow } from "@sal-ishi/engine/supplier";
import { capOf } from "@sal-ishi/engine/core";
import { myProv } from "../me";
import type { CaseId, Service, World } from "@sal-ishi/engine/types";
import { DOW, date, dm, monthName, monthStart, MONTHS, num, pct, rel, wd } from "@sal-ishi/engine/util";
import { act, useCalc, useWorld } from "../store";
import { Attendance, type Mode } from "../ui/Attendance";
import { Btn, Empty, Icon, imgOf, Sheet, Tag } from "../ui/kit";
import { go } from "../nav";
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
  const now = new Date();
  const d = useCalc((x) => dayOf(x, me, now.getHours() + now.getMinutes() / 60), [me]);
  const n = d.next;
  // טופס הנוכחות נפתח רק כשמבקשים. מה שנפתח נשאר פתוח, כדי שרואים מה נשמר
  const [open, setOpen] = useState<string[]>([]);
  const shown = xs.filter((s) => open.includes(s.id));
  const rest = xs.filter((s) => !open.includes(s.id));
  const report = (id: string) => {
    setOpen((o) => (o.includes(id) ? o : [...o, id]));
    requestAnimationFrame(() => document.getElementById(`roll-${id}`)?.scrollIntoView({ block: "start" }));
  };
  return (
    <>
      <div><h1>{d.n ? `בוקר טוב. ${d.n === 1 ? "קבוצה אחת" : `${d.n} קבוצות`} היום, ${d.n === 1 ? "ב" : "הראשונה ב"}-${d.first}` : "בוקר טוב. אין קבוצות היום"}</h1><p className="mut">{`יום ${DOW[wd(w.day)]}, ${date(w.day).getUTCDate()} ב${MONTHS[date(w.day).getUTCMonth()]}`}. קבוצות היום שלך, ומה מחכה.</p></div>
      {n && <section className="card nowc">
        <img src={imgOf(tpl(n.s))} alt="" />
        <div className="grow"><p className="sm mut">{n.day === w.day ? "המפגש הקרוב" : `המפגש הבא, ${rel(n.day, w.day)}`} · {w.nbs.find((x) => x.id === n.s.nb)?.name}</p><h2>{tpl(n.s).name}, {n.s.hour}</h2><p className="mut">{n.s.place}. {n.s.taken} רשומים.</p></div>
        {n.day === w.day && !n.done ? <Btn v="main" big icon="ClipboardCheck" onClick={() => report(n.s.id)}>לדווח מי הגיע</Btn> : n.done ? <Tag tone="green">דווח</Tag> : null}
      </section>}
      {shown.map((s) => <div key={s.id + w.day} id={`roll-${s.id}`}><Roll w={w} s={s} /></div>)}
      {!xs.length && <Empty icon="CalendarOff" title="אין מפגשים היום">{next ? `המפגש הבא ${rel(next, w.day)}.` : "אין מפגשים בשבוע הקרוב."}</Empty>}
      {rest.length > 0 && (
        <details className="card fold"><summary><h2>{shown.length ? (rest.length === 1 ? "עוד מפגש היום" : `עוד ${rest.length} מפגשים היום`) : "המפגשים של היום"}</h2><span className="mut">{rest.map((s) => `${tpl(s).short} ${s.hour}`).join(", ")}</span><Icon n="ChevronDown" /></summary>
          <div className="pad col">{rest.map((s) => <div key={s.id + w.day} id={`roll-${s.id}`}><Roll w={w} s={s} /></div>)}</div>
        </details>
      )}
      <section className="card pad col">
        <div className="row sp wrap"><h2>התשלום על {MONTHS[date(monthStart(monthStart(w.day) - 1)).getUTCMonth()]}</h2><Btn v="quiet" onClick={() => go("provider-pay")}>לפירוט</Btn></div>
        <Flow w={w} me={me} m={monthStart(monthStart(w.day) - 1)} />
      </section>
      <div className="two">
        <Groups w={w} me={me} />
        <Chances w={w} me={me} />
      </div>
      <div className="two">
        <Versus w={w} me={me} />
      </div>
      <Earlier w={w} me={me} />
      <Orders w={w} me={me} />
      <Ahead w={w} me={me} />
    </>
  );
}
/** ארבעה שלבים, ומה מעכב */
function Flow({ w, me, m }: { w: World; me: string; m: number }) {
  const f = useCalc((x) => payFlow(x, me, m), [me, m]);
  return (
    <>
      <p><b className="big num">{num(f.due)} ₪</b></p>
      <ol className="pflow">{f.steps.map((s, i) => <li key={s.name} className={s.done ? "done" : f.steps[i - 1]?.done ?? true ? "now" : ""}><b>{s.done && <Icon n="Check" s={16} />}{s.name}</b><span className="sm">{s.text}</span><span className="sr">{s.done ? "הושלם" : "עוד לא"}</span></li>)}</ol>
      {f.block && <p className="blocked" role="status"><Icon n="TriangleAlert" s={18} />{f.block}</p>}
    </>
  );
}
function Groups({ w, me }: { w: World; me: string }) {
  const xs = w.services.filter((s) => s.provider === me && runs(w, s) && s.hour);
  const people = xs.reduce((a, s) => a + s.taken, 0);
  return (
    <section className="card pad col">
      <h2>הקבוצות שלך</h2>
      <p className="sm mut">{xs.length} קבוצות, {num(people)} הרשמות</p>
      <ul className="col">{xs.map((s) => <li key={s.id} className="grp"><img src={imgOf(tpl(s))} alt="" /><span><b>{tpl(s).short}</b><br /><span className="sm mut">{w.nbs.find((x) => x.id === s.nb)?.name}, {s.days.map((d) => DOW[d]).join(" ")} {s.hour}</span></span><span className="fill"><span className="bar" aria-hidden><i style={{ width: `${Math.min(1, s.taken / Math.max(1, capOf(s))) * 100}%` }} /></span><span className="sm num">{s.taken} מתוך {capOf(s)}{s.taken >= capOf(s) ? ", מלאה" : ""}</span></span></li>)}</ul>
    </section>
  );
}
/** ביקוש אמיתי בלי מענה, בסוגי שירות שהספק כבר נותן */
function Chances({ w, me }: { w: World; me: string }) {
  const xs = useCalc((x) => offers(x, me), [me]);
  return (
    <section className="card pad col">
      <h2>הזדמנויות בשבילך</h2>
      {xs.length ? <ul className="col">{xs.slice(0, 3).map((c) => (
        <li key={c.nb + c.tpl} className="opp col">
          <p><b>{c.n} אנשים ב{c.place} מחפשים {c.service}</b></p>
          {c.basis && <p className="sm mut">{c.basis}</p>}
          {c.sent ? <p className="sm"><Icon n="Check" s={16} /> ההצעה נשלחה לרכזת</p> : <div><Btn v="main" onClick={() => act({ t: "suggest", nb: c.nb, name: me, tpl: c.tpl, note: `מציעים לפתוח קבוצה. ${c.n} ביקשו`, role: "provider" })}>להציע קבוצה<span className="sr">, {c.service}, {c.place}</span></Btn></div>}
        </li>))}</ul> : <p className="mut">אין כרגע ביקוש בלי מענה בסוגי השירות שלך.</p>}
      <p className="sm mut">ההצעה נכנסת לתור של הרכזת, וההחלטה שלה.</p>
    </section>
  );
}
const DOCS_STATE = { ok: ["בתוקף", "green"], soon: ["עומד לפוג", "amber"], bad: ["חסר או פג", "red"] } as const;
function Versus({ w, me }: { w: World; me: string }) {
  const m = useCalc((x) => mineOf(x, me), [me]);
  return (
    <>
      <section className="card pad col">
        <h2>איך זה עובד אצלך</h2>
        {m.compare.map((c) => <div key={c.name} className="col" style={{ gap: 4 }}>
          <div className="row sp"><b>{c.name}</b><span className="num">{c.mine === null ? "מעט נתונים" : pct(c.mine)}</span></div>
          <div className="ub vs"><div className="bar" role="img" aria-label={`${c.name}: אצלך ${c.mine === null ? "אין מספיק נתונים" : pct(c.mine)}, חציון הספקים ${c.median === null ? "לא מוצג" : pct(c.median)}`}><i style={{ width: pct(c.mine ?? 0) }} />{c.median !== null && <u style={{ insetInlineStart: pct(c.median) }} />}</div></div>
          <span className="sm mut">חציון הספקים: {c.median === null ? "מעט נתונים" : pct(c.median)}</span>
        </div>)}
      </section>
      <section className="card pad col">
        <h2>מסמכים והסכם</h2>
        <ul className="col">{m.docs.map((d) => <li key={d.name} className="row sp wrap"><span>{d.name}{d.until ? <span className="sm mut"> עד {dm(d.until)}</span> : null}</span><Tag tone={DOCS_STATE[d.state][1]}>{DOCS_STATE[d.state][0]}</Tag></li>)}</ul>
      </section>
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
      <div className="card pad col"><Flow w={w} me={me} m={m} /></div>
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
