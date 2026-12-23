import { useState } from "react";
import { full, live } from "@sal-ishi/engine/core";
import { movable, spread, team, type Load } from "@sal-ishi/engine/ops";
import type { World } from "@sal-ishi/engine/types";
import { dm, num, pct, rel } from "@sal-ishi/engine/util";
import { act, useCalc } from "../store";
import { Btn, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Pick } from "./Manage";

/** מי עמוסה, מי נעדרת, ואיך מאזנים בלי לנתק קשרים קיימים */
export function Team({ w, nb }: { w: World; nb?: string }) {
  const ts = useCalc((x) => team(x, nb).sort((a, b) => b.late - a.late || b.weight - a.weight), [nb]);
  const [mv, setMv] = useState<Load | null>(null);
  const [aw, setAw] = useState<Load | null>(null);
  const [menu, setMenu] = useState<Load | null>(null);
  const [add, setAdd] = useState(false);
  const [end, setEnd] = useState<Load | null>(null);
  const { w3, lightW } = w.rules.policy;
  const max = Math.max(w.rules.caseload, ...ts.map((t) => t.n));
  const over = ts.filter((t) => t.n > w.rules.caseload).length;
  const late = ts.reduce((a, t) => a + t.late, 0);
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>{over ? `${over === 1 ? "מלווה אחת" : `${over} מלוות`} מעל התקן` : "כל הצוות בתוך התקן"}{late ? `, ${late} פניות באיחור` : ""}</h1><p className="mut">התקן: {w.rules.caseload} אנשים למלווה, ו-{w.rules.sla} ימי עבודה לטיפול בפנייה</p></div><Btn icon="UserPlus" onClick={() => setAdd(true)}>להוסיף מלווה</Btn></div>
      <Pick w={w} base="team" nb={nb} setup />
      {ts.length ? (
        <div className="card xs"><table className="tb"><thead><tr><th>מלווה</th><th style={{ width: "28%" }}>אנשים</th><th className="hide-m">משוקלל</th><th>להיום</th><th>באיחור</th><th><span className="sr">פעולות</span></th></tr></thead><tbody>
          {ts.map((t) => (
            <tr key={t.c.id}><td><b>{t.c.name}</b><div className="sm mut">{w.nbs.find((n) => n.id === t.c.nb)!.name}{t.c.away ? `. נעדרת עד ${dm(t.c.away.until)}, מחליפה ${w.comps.find((c) => c.id === t.c.away!.cover)?.name}` : ""}</div></td>
              <td><div className="ub"><div className="bar"><i style={{ width: pct(t.n / max), background: t.n > w.rules.caseload ? "var(--bad)" : undefined }} /><u style={{ insetInlineStart: pct(w.rules.caseload / max) }} /></div><span className="num">{t.n}</span></div></td>
              <td className="num hide-m">{num(t.weight)}</td><td className="num">{t.open}</td><td className="num">{t.late ? <Tag tone={t.late >= 5 ? "red" : "amber"}>{t.late}</Tag> : 0}</td>
              <td><div className="row wrap" style={{ gap: 6 }}><Btn v="quiet" onClick={() => setMv(t)} disabled={!t.n}>להעביר</Btn>{t.c.away ? <Btn v="quiet" onClick={() => act({ t: "back", comp: t.c.id })}>חזרה</Btn> : <Btn v="quiet" onClick={() => setMenu(t)} aria-label={`עוד פעולות: ${t.c.name}`}><Icon n="Ellipsis" /></Btn>}</div></td></tr>))}
        </tbody></table></div>
      ) : <Empty icon="Users" title="עוד אין מלוות בשכונה הזאת"><Btn v="main" onClick={() => setAdd(true)}>להוסיף מלווה</Btn></Empty>}
      <p className="sm mut">משוקלל: אדם ברמה 1 נספר 0.85, ברמה 2 אחד, וברמה 3 {w3 ?? 1.45}.{lightW !== null ? ` ליווי מצומצם: כפול ${lightW}.` : ""} זו הנחת עבודה שצריך לכייל בפיילוט.</p>
      {menu && <Sheet title={menu.c.name} onClose={() => setMenu(null)}><div className="col"><Btn big wide icon="CalendarOff" onClick={() => { setAw(menu); setMenu(null); }}>היעדרות ומחליפה</Btn><Btn big wide icon="LogOut" onClick={() => { setEnd(menu); setMenu(null); }}>סיום עבודה</Btn></div></Sheet>}
      {mv && <Move w={w} t={mv} close={() => setMv(null)} />}
      {aw && <Away w={w} t={aw} close={() => setAw(null)} />}
      {add && <Add w={w} nb={nb} close={() => setAdd(false)} />}
      {end && <Sheet title={`סיום עבודה: ${end.c.name}`} onClose={() => setEnd(null)} foot={<Btn v="bad" big wide onClick={() => { act({ t: "compend", comp: end.c.id }); setEnd(null); }}>לסיים ולהעביר {end.n} אנשים לשיבוץ</Btn>}><div className="col"><p>{end.n} אנשים יופיעו היום במסך הקליטה כמי שמחכים למלווה. התיקים, המטרות וההיסטוריה נשארים.</p><p className="mut">הסיום נספר במדד שימור המלוות.</p></div></Sheet>}
    </div>
  );
}
function Move({ w, t, close }: { w: World; t: Load; close: () => void }) {
  const others = useCalc((x) => team(x, t.c.nb).filter((o) => o.c.id !== t.c.id && !o.c.away));
  const spare = movable(w, t.c.id, 40).length;
  const [k, setK] = useState(Math.max(1, Math.min(spare, 20, Math.round((t.n - Math.min(t.n, ...others.map((o) => o.n))) / 2))));
  const ps = movable(w, t.c.id, k);
  const mv = useCalc((x) => spread(x, movable(x, t.c.id, k), others.map((o) => o.c.id)), [k]);
  const over = others.filter((o) => { const k2 = mv.filter((m) => m[1] === o.c.id).length; return k2 > 0 && o.n + k2 > w.rules.caseload; });
  return (
    <Sheet title={`להעביר מ${t.c.name}`} onClose={close} foot={<Btn v="main" big wide disabled={!mv.length} onClick={() => { act({ t: "assign", moves: mv }); close(); }}>להעביר {mv.length} אנשים</Btn>}>
      {others.length ? (
        <div className="col" style={{ gap: 16 }}>
          <label className="rng"><span className="row sp"><span>כמה אנשים</span><b className="num">{k}</b></span><input type="range" min={1} max={Math.max(1, spare)} value={k} onChange={(e) => setK(+e.target.value)} /></label>
          <p>רק מי שהצטרפו לאחרונה ואין להם פנייה פתוחה, כדי לא לנתק קשר באמצע טיפול.</p>
          <table className="tb"><thead><tr><th>מלווה</th><th>היום</th><th>אחרי</th></tr></thead><tbody><tr><td>{t.c.name}</td><td className="num">{t.n}</td><td className="num"><b>{t.n - mv.length}</b></td></tr>{others.map((o) => <tr key={o.c.id}><td>{o.c.name}</td><td className="num">{o.n}</td><td className="num"><b>{o.n + mv.filter((m) => m[1] === o.c.id).length}</b></td></tr>)}</tbody></table>
          {over.length > 0 && <div className="ask"><p><b>{over.map((o) => o.c.name).join(", ")} תעבור את התקן של {w.rules.caseload}.</b> העברה לא תפתור את העומס. צריך עוד מלווה בשכונה.</p></div>}
          <details><summary className="lnk" style={{ cursor: "pointer" }}>מי עובר</summary><ul className="chips" style={{ marginTop: 8 }}>{ps.map((p) => <li key={p.id} className="tag">{full(p)}, רמה {p.level}</li>)}</ul></details>
        </div>
      ) : <p>אין בשכונה מלווה נוספת. צריך קודם להוסיף מלווה.</p>}
    </Sheet>
  );
}
function Away({ w, t, close }: { w: World; t: Load; close: () => void }) {
  const others = useCalc((x) => team(x, t.c.nb).filter((o) => o.c.id !== t.c.id && !o.c.away).sort((a, b) => a.weight - b.weight));
  const [d, setD] = useState(5);
  const [c, setC] = useState(others[0]?.c.id ?? "");
  return (
    <Sheet title={`היעדרות של ${t.c.name}`} onClose={close} foot={<Btn v="main" big wide disabled={!c} onClick={() => { act({ t: "away", comp: t.c.id, until: w.day + d, cover: c }); close(); }}>להפעיל החלפה עד {dm(w.day + d)}</Btn>}>
      {others.length ? (
        <div className="col" style={{ gap: 16 }}>
          <div className="chips" role="group" aria-label="כמה זמן">{[1, 5, 14, 30].map((x) => <button type="button" className="chip" key={x} aria-pressed={d === x} onClick={() => setD(x)}>{x === 1 ? "עד מחר" : x === 5 ? "שבוע" : x === 14 ? "שבועיים" : "חודש"}</button>)}</div>
          <div className="col" role="radiogroup" aria-label="מי מחליפה" style={{ gap: 8 }}>{others.map((o) => <button type="button" role="radio" aria-checked={c === o.c.id} className="opt" key={o.c.id} onClick={() => setC(o.c.id)}><i className="k">{c === o.c.id && <Icon n="Check" s={14} />}</i><b>{o.c.name}</b><span>{o.n} אנשים, {o.open} פניות להיום. עם ההחלפה: {o.open + t.open}</span></button>)}</div>
          <p className="mut">האנשים נשארים של {t.c.name}. רק הפניות עוברות, וחוזרות לבד {rel(w.day + d + 1, w.day)}.</p>
        </div>
      ) : <p>אין בשכונה מלווה פנויה להחליף.</p>}
    </Sheet>
  );
}
function Add({ w, nb, close }: { w: World; nb?: string; close: () => void }) {
  const [n, setN] = useState("");
  const [to, setTo] = useState(nb ?? w.nbs[0]?.id ?? "");
  return (
    <Sheet title="מלווה חדשה" onClose={close} foot={<Btn v="main" big wide disabled={!n.trim() || !to} onClick={() => { act({ t: "compadd", nb: to, name: n.trim() }); close(); }}>להוסיף</Btn>}>
      <div className="col" style={{ gap: 16 }}>
        <label className="col" style={{ gap: 6 }}><b>שם פרטי</b><input type="text" value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label className="col" style={{ gap: 6 }}><b>שכונה</b><select value={to} onChange={(e) => setTo(e.target.value)}>{w.nbs.map((x) => <option key={x.id} value={x.id}>{x.name}{x.setup ? ", בהקמה" : ""}</option>)}</select></label>
        <p className="mut">מתחילה בלי אנשים. אחרי ההוספה אפשר להעביר אליה מהמלוות העמוסות.</p>
      </div>
    </Sheet>
  );
}
