// מה למדנו: מה מחזיק אנשים לאורך זמן, ואת מי.
import { useState } from "react";
import { BARRIERS, BARRIER_IDS } from "@sal-ishi/engine/data";
import { learned } from "@sal-ishi/engine/goals";
import type { BarrierId } from "@sal-ishi/engine/types";
import { pct } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { useCalc } from "../store";
import { Btn } from "../ui/kit";

export function Learned() {
  const [b, setB] = useState<BarrierId | null>("fall");
  const x = useCalc((w) => learned(w, b), [b]);
  const rows = (xs: typeof x.best) => <ul className="gbars wide">{xs.map((r) => <li key={r.t.key} className={r.rate < 0.5 ? "hot" : ""}><span>{r.t.short}</span><span className="bar" aria-hidden><i style={{ width: pct(r.rate) }} /></span><span className="num"><b>{pct(r.rate)}</b> <small className="mut">{r.kept} מתוך {r.n}</small></span></li>)}</ul>;
  return (
    <div className="page">
      <div><h1>מה מחזיק אנשים, ואת מי</h1><p className="mut">מי שעדיין מגיע אחרי שמונה שבועות, מתוך מי שהתחיל לפני כן.</p></div>
      <div className="chips" role="group" aria-label="לפי קושי">
        <button type="button" className="chip" aria-pressed={!b} onClick={() => setB(null)}>כולם</button>
        {BARRIER_IDS.map((k) => <button type="button" key={k} className="chip" aria-pressed={b === k} onClick={() => setB(k)}>{BARRIERS[k].about}</button>)}
      </div>
      <section className="card pad col">
        {x.best.length ? <><h2>מחזיק הכי טוב</h2>{rows(x.best)}{x.worst.length > 0 && <><h2>מחזיק הכי פחות</h2>{rows(x.worst)}</>}</> : <p className="mut">עוד אין מספיק ניסיון לקושי הזה.</p>}
        <p className="sm mut">קשר, לא סיבה. ההמלצות מתעדכנות רק אחרי אישור.</p>
      </section>
      <div><Btn icon="ArrowLeft" onClick={() => go("state-works")}>כל השירותים, והאם זה עובד לכולם</Btn></div>
    </div>
  );
}
