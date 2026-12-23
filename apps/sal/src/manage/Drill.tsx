// מהסכום בחשבון עד המפגש הבודד: קבוצה, מפגש, ואז כמה היו בחדר, מי דיווח ומה תוקן. בלי שמות של משתתפים.
import { useState } from "react";
import { canRecord } from "@sal-ishi/engine/access";
import { tpl } from "@sal-ishi/engine/core";
import { drill, type DrillLine, type DrillSession } from "@sal-ishi/engine/drill";
import type { PayRow } from "@sal-ishi/engine/ops";
import type { World } from "@sal-ishi/engine/types";
import { dm, DOW, monthName, num, wd } from "@sal-ishi/engine/util";
import { net } from "../link";
import { Attendance } from "../ui/Attendance";
import { Btn, Sheet, Tag } from "../ui/kit";

export interface Spot { svc?: string; day?: number }

const KINDS = [["full", "הגעות במחיר מלא"], ["part", "הגעות חלקיות, הסל נגמר"], ["late", "ביטולים מאוחרים"]] as const;
const arrivals = (n: number) => (n === 1 ? "הגעה אחת" : `${n} הגעות`);

export function Drill({ w, r, at, close }: { w: World; r: PayRow; at: Spot; close: () => void }) {
  const [spot, setSpot] = useState<Spot>(at);
  const [edit, setEdit] = useState(false);
  const lines = drill(w, r);
  const l = lines.find((x) => x.s.id === spot.svc);
  const x = l?.sessions.find((y) => y.day === spot.day);
  const go = (next: Spot) => { setSpot(next); setEdit(false); };
  const where = (s: DrillLine["s"]) => `${tpl(s).name}, ${w.nbs.find((n) => n.id === s.nb)?.name ?? ""}`;
  const title = x && l ? `${where(l.s)}, ${dm(x.day)}` : l ? where(l.s) : `${r.prov}, ${monthName(r.month)}`;
  const back = x ? { svc: spot.svc } : l ? {} : null;
  return (
    <Sheet title={title} onClose={close} foot={back ? <Btn onClick={() => go(back)}>חזרה</Btn> : undefined}>
      {!l && <div className="col">
        <p><b className="num">{num(r.due)} ₪</b> לתשלום. לוחצים על קבוצה כדי לראות את המפגשים.</p>
        <ul className="sessions">{lines.map((y) => <li key={y.s.id}><button type="button" className="lnk" onClick={() => go({ svc: y.s.id })}>{where(y.s)}</button><b className="num">{num(y.sum)} ₪</b></li>)}
          {r.adj.map((a) => <li key={a.id}><span>תיקון מ{monthName(a.month)}{a.svc ? `, ${dm(a.day)}` : ": יתרה שעברה"}</span><b className="num">{num(a.sum)} ₪</b></li>)}</ul>
      </div>}
      {l && !x && <div className="col">
        <ul className="sessions">{KINDS.filter(([k]) => l[k][0]).map(([k, name]) => <li key={k}><span>{l[k][0]} {name}</span><span className="num">{num(l[k][1])} ₪</span></li>)}<li><b>סך הכול</b><b className="num">{num(l.sum)} ₪</b></li></ul>
        <ul className="sessions">{l.sessions.map((y) => <li key={y.day}><button type="button" className="lnk" onClick={() => go({ svc: l.s.id, day: y.day })}>{DOW[wd(y.day)]} {dm(y.day)}</button>
          <span className="row wrap">{y.missing ? <Tag tone="red">לא דווח</Tag> : <span>{arrivals(y.came)}</span>}{y.rec && y.rec.rev > 1 && <Tag tone="blue">תוקן</Tag>}</span><b className="num">{num(y.sum)} ₪</b></li>)}</ul>
      </div>}
      {l && x && (edit ? <Attendance key={x.rec?.rev ?? 0} w={w} svc={l.s.id} day={x.day} mode="ops" done={() => setEdit(false)} />
        : <One w={w} l={l} x={x} edit={() => setEdit(true)} />)}
    </Sheet>
  );
}

function One({ w, l, x, edit }: { w: World; l: DrillLine; x: DrillSession; edit: () => void }) {
  const name = (id: string) => w.staff?.[id] ?? id;
  const can = !!net.me && !!l.s.hour && canRecord(w, net.me, l.s.id);
  const r = x.rec;
  return (
    <div className="col">
      {x.missing ? <p><Tag tone="red">לא דווח</Tag> המפגש לא משולם עד שמדווחים עליו.</p> : <>
        {r ? <>
          <ul className="sessions"><li><span>בחדר</span><b className="num">{r.n}</b></li><li><span>הגיעו מהרשומים</span><b className="num">{r.came.length}</b></li>{r.guests > 0 && <li><span>אורחים</span><b className="num">{r.guests}</b></li>}</ul>
          <ul className="sessions">{r.log.map((e) => <li key={e.rev}><span>{e.rev === 1 ? "דיווח" : "תיקון"}: <b>{name(e.by)}</b>, {dm(e.at)}{e.rev > 1 && `. ${e.came} הגיעו, ${e.n} בחדר`}{e.why ? `. ${e.why}` : ""}</span></li>)}</ul>
        </> : <p>{l.s.hour ? "מפגש ישן, בלי מספר בחדר ובלי שם מדווח." : "אספקה של מוצר."}</p>}
        <ul className="sessions">{KINDS.filter(([k]) => x[k]).map(([k, label]) => <li key={k}><span>{x[k]![0]} {label}</span><span className="num">{num(x[k]![1])} ₪</span></li>)}<li><b>{x.changed ? "סכום המפגש בחשבון שאושר" : "סכום המפגש"}</b><b className="num">{num(x.sum)} ₪</b></li></ul>
      </>}
      {x.changed && <p>תוקן אחרי שהחשבון אושר. ההפרש עובר לחשבון הבא.</p>}
      {can && <div><Btn icon="Pencil" onClick={edit}>{r ? "לתקן" : "לרשום נוכחות"}</Btn></div>}
    </div>
  );
}
