import { useState } from "react";
import { live } from "@sal-ishi/engine/core";
import { CATS } from "@sal-ishi/engine/data";
import { gates, plan, type Gate } from "@sal-ishi/engine/ops";
import type { Neighborhood, World } from "@sal-ishi/engine/types";
import { dm, num, rel } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, useCalc } from "../store";
import { Btn, Icon, Sheet, Tag } from "../ui/kit";

/** הקמת שכונה: תוכנית מחושבת, תנאים לפתיחה, ופתיחה רק כשכולם סגורים */
export function Launch({ w, nb }: { w: World; nb?: string }) {
  const xs = w.nbs.filter((n) => n.setup);
  const [add, setAdd] = useState(false);
  const cur = xs.find((n) => n.id === nb) ?? xs[0];
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>{xs.length ? (xs.length === 1 ? "שכונה אחת בהקמה" : `${xs.length} שכונות בהקמה`) : "אין שכונה בהקמה"}</h1><p className="mut">{live(w).length} שכונות כבר עובדות. אותם תנאים לכל שכונה חדשה.</p></div><Btn v="main" icon="Plus" onClick={() => setAdd(true)}>להקים שכונה</Btn></div>
      {xs.length > 1 && <div className="chips" role="group" aria-label="שכונה">{xs.map((n) => <button type="button" className="chip" key={n.id} aria-pressed={n === cur} onClick={() => go(`manage-launch_${n.id}`)}>{n.name}</button>)}</div>}
      {cur && <One key={cur.id} w={w} n={cur} />}
      {add && <New w={w} close={() => setAdd(false)} />}
    </div>
  );
}
function One({ w, n }: { w: World; n: Neighborhood }) {
  const gs = useCalc((x) => gates(x, n), [n.id]);
  const pl = useCalc((x) => plan(x, n.n, n.setup!.opens), [n.id]);
  const done = gs.filter((g) => g.done).length;
  const left = n.setup!.opens - w.day;
  const due = (g: Gate) => n.setup!.opens - g.before;
  const late = gs.filter((g) => !g.done && due(g) < w.day).length;
  return (
    <>
      <section className="card pad col">
        <div className="row sp wrap"><div><h2 style={{ fontSize: 23 }}>{n.name}</h2><p className="mut">{num(n.n)} זכאים. פתיחה ב-{dm(n.setup!.opens)}, {left > 0 ? `עוד ${left} ימים` : "המועד הגיע"}.</p></div><div style={{ textAlign: "end" }}><b className="num" style={{ fontSize: 24 }}>{done}/{gs.length}</b><p className="sm mut">תנאים סגורים{late ? `, ${late} באיחור` : ""}</p></div></div>
        <div className="stack" style={{ height: 10 }} role="img" aria-label={`${done} מתוך ${gs.length} תנאים סגורים`}>{gs.map((g) => <i key={g.k} style={{ flex: 1, background: g.done ? "var(--ok)" : due(g) < w.day ? "var(--bad)" : "#D5DAE1", borderInlineEnd: "2px solid #fff" }} />)}</div>
        <ul className="gates">
          {gs.map((g) => (
            <li key={g.k} className={g.done ? "ok" : due(g) < w.day ? "late" : ""}>
              <span className="n"><Icon n={g.done ? "Check" : due(g) < w.day ? "CircleAlert" : "Circle"} s={18} /></span>
              <div><b>{g.name}</b><span className="sr">{g.done ? " סגור" : " פתוח"}</span><p className="mut">{g.now}</p></div>
              <span className="sm mut">{g.owner}<br />{g.done ? "" : `עד ${dm(due(g))}`}</span>
              {g.manual ? <Btn v={g.done ? "quiet" : "line"} onClick={() => act({ t: "nbcheck", nb: n.id, k: g.k, on: !g.done })}>{g.done ? "לפתוח מחדש" : "לאשר"}</Btn> : <Btn v={g.done ? "quiet" : "main"} onClick={() => go(`manage-${g.go}`)}>{g.done ? "לראות" : "להשלים"}</Btn>}
            </li>
          ))}
        </ul>
        <div className="row wrap"><Btn v="main" big disabled={done < gs.length} onClick={() => act({ t: "nbopen", nb: n.id })}>לפתוח את {n.name}</Btn>{done < gs.length && <span className="mut sm">הכפתור נפתח כשכל התנאים סגורים. אי אפשר לדלג.</span>}</div>
      </section>
      <section className="card pad col">
        <h2>מה צריך כדי לעבוד ביום הראשון</h2>
        <p className="mut">מחושב מהצריכה בשכונות הפעילות, לפי {num(n.n)} זכאים ותקן {w.rules.caseload}.</p>
        <Need pl={pl} />
      </section>
    </>
  );
}
function Need({ pl }: { pl: ReturnType<typeof plan> }) {
  return <dl className="kp four"><div><dt>מלוות</dt><dd className="num">{pl.comps}</dd></div><div><dt>קבוצות שבועיות</dt><dd className="num">{pl.cats.reduce((a, c) => a + c.need, 0)}<small>{pl.cats.map((c) => `${CATS[c.c].short} ${c.need}`).join(", ")}</small></dd></div><div><dt>עלות חודשית</dt><dd className="num">{num(pl.cost)} ₪<small>שירותים שניתנו, ליווי, קהילה וניהול</small></dd></div><div><dt>שבועות להקמה</dt><dd className="num">{pl.weeks}</dd></div></dl>;
}
function New({ w, close }: { w: World; close: () => void }) {
  const [name, setName] = useState("");
  const [n, setN] = useState(200);
  const [wk, setWk] = useState(10);
  const [copy, setCopy] = useState(live(w)[0]?.id ?? "");
  const [lang, setLang] = useState("עברית");
  const [auth, setAuth] = useState(live(w)[0]?.auth ?? "");
  const known = [...new Set(w.nbs.map((x) => x.auth).filter(Boolean))] as string[];
  const opens = w.day + wk * 7;
  const pl = useCalc((x) => plan(x, n, opens), [n, wk]);
  return (
    <Sheet title="שכונה חדשה" onClose={close} foot={<Btn v="main" big wide disabled={!name.trim() || !auth.trim()} onClick={() => { act({ t: "nbadd", name: name.trim(), n, opens, lang, copy: copy || undefined, auth: auth.trim() }); close(); go("manage-launch"); }}>להתחיל הקמה</Btn>}>
      <div className="col form">
        <label><b>שם השכונה או היישוב</b><input type="text" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><b>רשות מקומית</b><input type="text" list="auths" value={auth} onChange={(e) => setAuth(e.target.value)} /><datalist id="auths">{known.map((x) => <option key={x} value={x} />)}</datalist><span className="sm mut">מספר השירותים והמפעילים נבדק לפי רשות.</span></label>
        <label className="rng"><span className="row sp"><b>זכאים</b><b className="num">{num(n)}</b></span><input type="range" min={60} max={2000} step={20} value={n} onChange={(e) => setN(+e.target.value)} /></label>
        <label className="rng"><span className="row sp"><b>פתיחה</b><b className="num">{rel(opens, w.day)}, בעוד {wk} שבועות</b></span><input type="range" min={4} max={26} value={wk} onChange={(e) => setWk(+e.target.value)} /></label>
        {wk < 8 && <p><Tag tone="amber">לוח צפוף</Tag> הסכם עם רשות לבדו צריך להיסגר שמונה שבועות לפני הפתיחה.</p>}
        <label><b>שפה עיקרית</b><select value={lang} onChange={(e) => setLang(e.target.value)}>{["עברית", "ערבית", "רוסית"].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label><b>לוח שירותים להתחלה</b><select value={copy} onChange={(e) => setCopy(e.target.value)}>{live(w).map((x) => <option key={x.id} value={x.id}>להעתיק מ{x.name}</option>)}<option value="">להתחיל מריק</option></select></label>
        <div style={{ background: "#F6F6F4", borderRadius: 12, padding: "4px 14px" }}><Need pl={pl} /></div>
      </div>
    </Sheet>
  );
}
