import { useState } from "react";
import { live } from "@sal-ishi/engine/core";
import { ENTRY } from "@sal-ishi/engine/data";
import { fund, reqs, reqText, sugs, sugType } from "@sal-ishi/engine/policy";
import type { Sug, World } from "@sal-ishi/engine/types";
import { dm, num, rel } from "@sal-ishi/engine/util";
import { Suggest } from "../companion/Track";
import { net } from "../link";
import { act, useCalc } from "../store";
import { Btn, Icon, Sheet, Tag } from "../ui/kit";
import { Pick } from "./Manage";

/** מה שמחכה להחלטה של רכז או של הרמה הארצית, ותקציב הקהילה שממנו זה ממומן */
export function Asks({ w, nb }: { w: World; nb?: string }) {
  const rs = useCalc((x) => reqs(x, nb), [nb]);
  const ss = useCalc((x) => sugs(x, nb), [nb]);
  const fs = useCalc((x) => live(x).filter((n) => !nb || n.id === nb).map((n) => ({ n, f: fund(x, n.id) })), [nb]);
  const [see, setSee] = useState<Sug | null>(null);
  const [add, setAdd] = useState(false);
  const [pay, setPay] = useState(false);
  const nm = (id: string) => w.nbs.find((n) => n.id === id)?.name;
  const k = rs.length + ss.length;
  // הגורם המקצועי מחליט בבקשות ולא מנהל תקציב
  const narrow = !!net.me?.prof && !net.me.hq;
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>{k ? (k === 1 ? "דבר אחד מחכה להחלטה" : `${k} דברים מחכים להחלטה`) : "אין בקשות פתוחות"}</h1><p className="mut">כל החלטה נרשמת בתיק, עם מי שהחליט</p></div>{!narrow && <Btn icon="Plus" onClick={() => setAdd(true)}>להציע ספק או יוזמה</Btn>}</div>
      <Pick w={w} base="asks" nb={nb} />
      <section className="col"><h2>בקשות על אנשים</h2>
        {rs.length ? <ul className="card jobs">{rs.map((r) => { const p = w.people.find((x) => x.id === r.pid); return (
          <li key={r.id}><span className="ji"><Icon n={r.k === "disc" ? "Percent" : r.k === "appeal" ? "Scale" : "Route"} /></span>
            <div><b>{reqText(r)}: {p?.first} {p?.last[0]}</b> <Tag tone={r.at === "hq" ? "amber" : "blue"}>{r.at === "hq" ? "רמה ארצית" : "רכז"}</Tag><p className="mut">{r.why}. {nm(r.nb)}, {rel(r.day, w.day)}.</p></div>
            <div className="row wrap ja"><Btn v="main" onClick={() => act({ t: "reqset", id: r.id, ok: true })}>לאשר</Btn><Btn onClick={() => act({ t: "reqset", id: r.id, ok: false })}>לא לאשר</Btn></div></li>); })}</ul> : <p className="mut">אין.</p>}
      </section>
      <section className="col"><h2>הצעות מהשטח</h2>
        {ss.length ? <ul className="card jobs">{ss.map((x) => <li key={x.id}><span className="ji"><Icon n="Lightbulb" /></span><div><b>{x.name}</b> {x.st === "committee" && <Tag tone="amber">בוועדת הסל</Tag>}<p className="mut">{sugType(x)}, {nm(x.nb)}. {x.note}. {rel(x.day, w.day)}{w.rules.policy.sugDays !== null ? `, תשובה עד ${dm(x.day + w.rules.policy.sugDays)}` : ""}.</p></div><div className="row ja"><Btn v="main" onClick={() => setSee(x)}>לבדוק</Btn></div></li>)}</ul> : <p className="mut">אין.</p>}
      </section>
      {!narrow && <section className="col">
        <div className="row sp wrap"><h2>תקציב הקהילה החודש</h2><Btn onClick={() => setPay(true)}>לרשום הוצאה</Btn></div>
        <div className="card xs"><table className="tb"><thead><tr><th>שכונה</th><th>תקציב</th><th>פעילות משותפת</th><th className="hide-m">הנחות</th><th className="hide-m">נקודות תרומה</th><th>נשאר</th></tr></thead><tbody>
          {fs.map(({ n, f }) => <tr key={n.id}><th scope="row" style={{ color: "var(--ink)" }}>{n.name}</th><td className="num">{num(f.total)} ₪</td><td className="num">{num(f.spent)}</td><td className="num hide-m">{num(f.relief)}</td><td className="num hide-m">{num(f.contrib)}</td><td className="num"><b>{num(f.free)} ₪</b></td></tr>)}
        </tbody></table></div>
        <p className="sm mut">20 ₪ לאדם בחודש. מממן מפגשים, ימי הולדת, הנחות ונקודות תרומה, ולא יורד מהסל של אף אחד.</p>
      </section>}
      {see && <Check x={see} close={() => setSee(null)} />}
      {add && <Suggest w={w} nb={nb ?? ""} close={() => setAdd(false)} />}
      {pay && <Spend w={w} nb={nb ?? live(w)[0]?.id ?? ""} close={() => setPay(false)} />}
    </div>
  );
}
function Check({ x, close }: { x: Sug; close: () => void }) {
  const [ok, setOk] = useState<number[]>([]);
  const [why, setWhy] = useState("");
  const end = (res: "ok" | "no" | "committee") => { act({ t: "sugset", id: x.id, res, why: why.trim() }); close(); };
  const all = ok.length === ENTRY.length;
  const send = x.tpl === "new" && x.st !== "committee";
  return (
    <Sheet title={x.name} onClose={close} foot={<div className="row wrap"><Btn v="main" big disabled={!all} onClick={() => end(send ? "committee" : "ok")}>{send ? "להעביר לוועדת הסל" : "לאשר ולהוסיף למפעילים"}</Btn><Btn big disabled={!why.trim()} onClick={() => end("no")}>לא לאשר</Btn></div>}>
      <div className="col">
        <p>{sugType(x)}. {x.note}.</p>
        <div className="col" style={{ gap: 8 }} role="group" aria-label="בדיקת כניסה לסל">{ENTRY.map((q, i) => <button type="button" role="checkbox" aria-checked={ok.includes(i)} className="opt sq" key={q} onClick={() => setOk(ok.includes(i) ? ok.filter((k) => k !== i) : [...ok, i])}><i className="k">{ok.includes(i) && <Icon n="Check" s={14} />}</i><b>{q}</b></button>)}</div>
        <p className="sm mut">{send ? "סוג שירות חדש נכנס לסל רק בהחלטת הוועדה." : "אחרי האישור צריך להשלים מסמכים לפני שפותחים קבוצה."}</p>
        <label className="col" style={{ gap: 6 }}><b>אם לא מאשרים, למה</b><input type="text" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      </div>
    </Sheet>
  );
}
function Spend({ w, nb, close }: { w: World; nb: string; close: () => void }) {
  const [to, setTo] = useState(nb);
  const [what, setWhat] = useState("");
  const [n, setN] = useState(200);
  const free = useCalc((x) => (to ? fund(x, to).free : 0), [to]);
  const stop = !what.trim() ? "חסר תיאור" : n > free ? `נשארו ${num(free)} ₪` : "";
  return (
    <Sheet title="הוצאה מתקציב הקהילה" onClose={close} foot={<><Btn v="main" big wide disabled={!!stop} onClick={() => { act({ t: "comm", nb: to, sum: n, what: what.trim() }); close(); }}>לרשום {num(n)} ₪</Btn>{stop && <span role="status" className="sm mut">{stop}</span>}</>}>
      <div className="col form">
        <label><b>שכונה</b><select value={to} onChange={(e) => setTo(e.target.value)}>{live(w).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label><b>על מה</b><input type="text" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="מפגש שכונתי, ימי הולדת" /></label>
        <label><b>סכום בשקלים</b><input type="number" className="inp" min={1} value={n} onChange={(e) => setN(Math.max(0, Math.round(+e.target.value)))} /></label>
      </div>
    </Sheet>
  );
}
