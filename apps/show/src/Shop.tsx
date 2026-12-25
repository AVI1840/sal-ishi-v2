// "500 נקודות. מה תבחרו?": המבקר ממלא את הסל. המסך לא מחשב: הכרטיסים, הסיבות ומה שחסר מגיעים מ-booth.
import { useState } from "react";
import { active, person, svcOf, tpl } from "@sal-ishi/engine/core";
import { CATS, WALLET } from "@sal-ishi/engine/data";
import { choose, drop, forMe, missing, shelf, summary } from "@sal-ishi/practice/booth";
import { HAIM } from "@sal-ishi/practice/story";
import type { Filter } from "@sal-ishi/engine/find";
import type { GoalId, World } from "@sal-ishi/engine/types";
import { ActivityCard, CAT_ICON } from "../../sal/src/citizen/ActivityCard";
import { Doors } from "../../sal/src/citizen/Doors";
import { Btn, Icon, imgOf as pic } from "../../sal/src/ui/kit";
import { edit, useCalc } from "./store";

export function Shop({ w, goals, done }: { w: World; goals: GoalId[]; done: () => void }) {
  const [f, setF] = useState<Filter>({});
  const h = person(w, HAIM);
  const all = useCalc((x) => shelf(x, goals), [goals]);
  const xs = useCalc((x) => shelf(x, goals, f), [goals, f]);
  const s = useCalc(summary);
  const need = useCalc(missing);
  const mine = active(h).map((e) => ({ e, s: svcOf(w, e.svc) }));
  return (
    <div className="shop cz">
      <div className="floor" tabIndex={0} role="region" aria-label="סל השירותים בשכונה">
        <div className="search"><Icon n="Search" s={24} /><input type="search" value={f.q ?? ""} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="חיפוש פעילות" placeholder="למשל: לשיר, ללכת, ללמוד טלפון" />{(f.q || f.cat) && <Btn v="quiet" icon="X" onClick={() => setF({})}>לנקות</Btn>}</div>
        <Doors cat={f.cat} count={(c) => all.filter((x) => tpl(x.m.s).cat === c).length} onPick={(cat) => setF({ ...f, cat })} />
        <ul className="grid">
          {xs.map((c) => (
            <li key={c.m.s.tpl}>
              <ActivityCard w={w} p={h} m={c.m} onOpen={() => edit((x) => (c.on ? drop(x, c.on) : choose(x, c.m.s.id)))} pick={{ on: !!c.on, no: c.no, tag: c.fits ? "מתאים לחיים" : undefined, add: "לבחור", remove: "בסל. להסיר" }} />
            </li>
          ))}
        </ul>
        {!xs.length && <p className="ct">לא מצאנו. לנסות מילה אחרת, או לבחור תחום.</p>}
      </div>
      <aside className="bag" aria-label="הסל של חיים">
        <div className="bagtop">
          <span className="ring" role="img" aria-label={`נשארו ${s.left} נקודות מתוך ${WALLET}`} style={{ background: `conic-gradient(var(--ok) 0 ${(s.used / WALLET) * 360}deg, #E4E7EB 0)` }}><span><b className="num">{s.left}</b></span></span>
          <p><b>נשארו {s.left} נקודות</b><span>מתוך {WALLET} בחודש</span></p>
        </div>
        <ul className="chosen" aria-label="מה שנבחר">
          {mine.map(({ e, s }) => { const t = tpl(s); return (
            <li key={e.id}>
              <button type="button" onClick={() => edit((x) => drop(x, e.id))} aria-label={`להסיר מהסל: ${t.name}`}>
                {t.kind === "product" ? <span className="ph" style={{ background: CATS[t.cat].bg, color: CATS[t.cat].c }}><Icon n={CAT_ICON[t.cat]} s={28} /></span> : <img src={pic(t)} alt="" />}
                <span>{t.short}</span>
                <Icon n="X" s={18} />
              </button>
            </li>); })}
          {!mine.length && <li className="empty">נוגעים בכרטיס, והוא נכנס לכאן</li>}
        </ul>
        <div className="go">
          <p className="need" role="status">{need ?? " "}</p>
          <Btn big wide icon="Sparkles" onClick={() => edit((x) => forMe(x, goals))}>לבחור בשבילי</Btn>
          <Btn v="main" big wide disabled={!!need} onClick={done}>זה הסל של חיים</Btn>
        </div>
      </aside>
    </div>
  );
}
