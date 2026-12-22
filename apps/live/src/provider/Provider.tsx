import { useState } from "react";
import { full, pts, recorded, runs, tpl } from "../engine/core";
import { myNb, myProv } from "../me";
import type { Service, World } from "../engine/types";
import { DOW, date, MONTHS, monthStart, num, rel, wd } from "../engine/util";
import { act, useCalc, useWorld } from "../store";
import { Btn, Empty, Icon, Tag } from "../ui/kit";
import { Shell } from "../ui/Shell";

const inNb = (w: World) => w.services.filter((s) => myNb(s.nb) && runs(w, s) && s.hour);
const roll = (w: World, s: Service, d = w.day) => w.people.flatMap((p) => p.enr.filter((e) => e.svc === s.id && e.status === "active" && e.start <= d).map((e) => ({ p, e })));

export function Provider({ view }: { view: string }) {
  const w = useWorld();
  const names = [...new Set(w.services.filter((s) => myNb(s.nb)).map((s) => s.provider))];
  const today = inNb(w).filter((s) => s.days.includes(wd(w.day))).sort((a, b) => a.hour.localeCompare(b.hour));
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
    </>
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
  const rows = useCalc((x) => {
    const a = monthStart(x.day);
    return x.services.filter((s) => myNb(s.nb) && s.provider === me).map((s) => {
      let c = 0, m = 0, sum = 0;
      for (const p of x.people) for (const e of p.enr) if (e.svc === s.id) { for (const [d, k] of e.att) if (d >= a) { if (k === "came") c++; else if (k === "missed") m++; } }
      for (const p of x.people) for (const l of p.led) if (l[0] >= a) { const e = p.enr.find((y) => y.id === l[2]); if (e?.svc === s.id) sum += l[1]; }
      return { s, c, m, sum };
    });
  }, [me]);
  const tot = rows.reduce((a, r) => a + r.sum, 0);
  return (
    <>
      <div><h1>{num(tot)} ₪ עד היום ב{MONTHS[date(w.day).getUTCMonth()]}</h1><p className="mut">תשלום לפי נוכחות שדווחה, בלי חשבונית לכל אדם.</p></div>
      <div className="card xs"><table className="tb"><thead><tr><th>שירות</th><th>הגעות</th><th>אי הגעות</th><th>לאדם</th><th>סכום</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.s.id}><td><b>{tpl(r.s).name}</b><div className="sm mut">{r.s.hour ? `${r.s.days.map((d) => DOW[d]).join(", ")} ${r.s.hour}` : "ביקור אחד"}</div></td><td className="num">{num(r.c)}</td><td className="num">{num(r.m)}</td><td className="num">{pts(tpl(r.s))}</td><td className="num"><b>{num(r.sum)}</b></td></tr>)}
      </tbody></table></div>
    </>
  );
}
