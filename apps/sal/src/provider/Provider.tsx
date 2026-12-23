import { useState } from "react";
import { full, priceOf, recorded, runs, sessions, tpl } from "@sal-ishi/engine/core";
import { CASE, CASE_IDS, orders } from "@sal-ishi/engine/fit";
import { provPay } from "@sal-ishi/engine/ops";
import { myNb, myProv } from "../me";
import type { CaseId, Service, World } from "@sal-ishi/engine/types";
import { DOW, date, dm, monthName, monthStart, MONTHS, num, rel, wd } from "@sal-ishi/engine/util";
import { act, useCalc, useWorld } from "../store";
import { Btn, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Shell } from "../ui/Shell";

const inNb = (w: World) => w.services.filter((s) => myNb(s.nb) && runs(w, s) && s.hour);
const roll = (w: World, s: Service, d = w.day) => w.people.flatMap((p) => p.enr.filter((e) => e.svc === s.id && e.status === "active" && e.start <= d).map((e) => ({ p, e })));

export function Provider({ view }: { view: string }) {
  const w = useWorld();
  const names = [...new Set(w.services.filter((s) => myNb(s.nb)).map((s) => s.provider))];
  const today = inNb(w).filter((s) => s.days.includes(wd(w.day)) && !s.off?.includes(w.day)).sort((a, b) => a.hour.localeCompare(b.hour));
  const [pick, setMe] = useState(today[0]?.provider ?? names[0] ?? "");
  const me = myProv() ?? pick;
  return (
    <Shell base="provider" cur={view || "today"} who={{ name: me, role: "מפעיל שירות", first: me || "מ", last: "" }} items={[["today", "מפגשים היום", "ClipboardCheck"], ["pay", "תשלום", "Receipt"]]} foot="רק הקבוצות שלך. בלי מידע על קשיים או בריאות.">
      <div className="page">
        {!myProv() && <label className="row wrap"><span className="mut">מחובר בתור</span><select style={{ width: 220 }} value={me} onChange={(e) => setMe(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>}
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
      <Orders w={w} me={me} />
      <Ahead w={w} me={me} />
    </>
  );
}
/** מוצרים וביקורי בית שהוזמנו. נקודות ותשלום רק אחרי אישור אספקה */
function Orders({ w, me }: { w: World; me: string }) {
  const xs = orders(w, (s) => s.provider === me && myNb(s.nb));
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
  const xs = roll(w, s);
  const [off, setOff] = useState<string[]>([]);
  const t = tpl(s);
  const sent = xs.length > 0 && xs.every((x) => recorded(x.e, w.day));
  const here = xs.filter((x) => !off.includes(x.e.id) && !recorded(x.e, w.day) && x.p.hospital === undefined);
  const out = xs.filter((x) => recorded(x.e, w.day) || x.p.hospital !== undefined);
  return (
    <section className="card pad col">
      <div className="row sp wrap"><div><h2>{t.name}, {s.hour}</h2><p className="mut">{w.nbs.length > 1 ? `${w.nbs.find((n) => n.id === s.nb)?.name}, ` : ""}{s.place}. {xs.length} רשומים.</p></div>{sent && <Tag tone="green">דווח</Tag>}</div>
      {sent ? <p>{xs.filter((x) => x.e.att.some((a) => a[0] === w.day && a[1] === "came")).length} הגיעו. מי שלא הגיע פעמיים ברצף עובר אוטומטית למלווה.</p> : (
        <>
          <p className="sm mut">כולם מסומנים כהגיעו. להוריד את הסימון ממי שלא הגיע.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 8 }}>
            {xs.map(({ p, e }) => { const dis = recorded(e, w.day) || p.hospital !== undefined; const on = !off.includes(e.id) && !dis; return (
              <button type="button" key={e.id} role="checkbox" aria-checked={on} disabled={dis} className="opt sq" onClick={() => setOff(on ? [...off, e.id] : off.filter((x) => x !== e.id))}>
                <i className="k">{on && <Icon n="Check" s={14} />}</i><b>{full(p)}</b>{(dis || e.buddy) && <span className="sm">{dis ? "הודיעו שלא יגיעו" : `מגיעים יחד עם ${e.buddy}`}</span>}
              </button>); })}
          </div>
          <div className="row wrap"><Btn v="main" big onClick={() => act({ t: "roll", svc: s.id, came: here.map((x) => x.e.id) })}>לשלוח: {here.length} הגיעו</Btn>{out.length > 0 && <span className="mut sm">{out.length} הודיעו מראש</span>}</div>
        </>
      )}
    </section>
  );
}
function Pay({ w, me }: { w: World; me: string }) {
  const cur = monthStart(w.day);
  const prev = monthStart(cur - 1);
  const [m, setM] = useState(cur);
  const r0 = useCalc((x) => provPay(x, me, m), [me, m]);
  const rows = r0.lines.flatMap((l) => { const s = w.services.find((x) => x.id === l.id); return s && myNb(s.nb) ? [{ s, c: l.came, m: l.missed, sum: l.sum }] : []; });
  const tot = rows.reduce((a, r) => a + r.sum, 0);
  const pd = r0.paid;
  const st = pd ? (pd.st === "paid" ? `שולם, אסמכתה ${pd.ref}` : pd.st === "failed" ? "ההעברה חזרה, בטיפול הרכז" : `אושר ב-${dm(pd.day)}, בדרך לתשלום`) : m === cur ? "החודש עוד פתוח" : r0.gaps ? `מעוכב: חסר דיווח על ${r0.gaps === 1 ? "מפגש אחד" : `${r0.gaps} מפגשים`}` : "מחכה לאישור הרכז";
  return (
    <>
      <div className="row sp wrap"><div><h1>{num(tot)} ₪ {m === cur ? "עד היום ב" : "ב"}{MONTHS[date(m).getUTCMonth()]}</h1><p className="mut">{st}. התשלום לפי נוכחות שדווחה, במחיר המלא.</p></div><div className="chips" role="group" aria-label="חודש">{[prev, cur].map((x) => <button type="button" className="chip" key={x} aria-pressed={m === x} onClick={() => setM(x)}>{monthName(x)}</button>)}</div></div>
      <div className="card xs"><table className="tb"><thead><tr><th>שירות</th><th>הגעות</th><th>אי הגעות</th><th>מחיר</th><th>סכום</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.s.id}><td><b>{tpl(r.s).name}</b><div className="sm mut">{r.s.hour ? `${r.s.days.map((d) => DOW[d]).join(", ")} ${r.s.hour}` : "ביקור אחד"}</div></td><td className="num">{num(r.c)}</td><td className="num">{num(r.m)}</td><td className="num">{priceOf(r.s)}</td><td className="num"><b>{num(r.sum)}</b></td></tr>)}
      </tbody></table></div>
    </>
  );
}
