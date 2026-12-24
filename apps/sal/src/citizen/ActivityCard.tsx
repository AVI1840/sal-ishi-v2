// כרטיס פעילות: עומד בפני עצמו, וכל מה שהוא צריך מגיע אליו מבחוץ.
import { perMonth, ptsOf, tpl } from "@sal-ishi/engine/core";
import { CATS } from "@sal-ishi/engine/data";
import { action, seats, STRONG } from "@sal-ishi/engine/find";
import type { Match } from "@sal-ishi/engine/match";
import type { Cat, Person, Service, World } from "@sal-ishi/engine/types";
import { Btn, Icon, imgOf } from "../ui/kit";
import { daysText } from "./Sheets";
import { useT } from "./text";

export const CAT_ICON: Record<Cat, string> = { belonging: "Users", health_function: "Footprints", resilience: "MessageCircle", digital: "Video", prevention_products: "ShieldCheck", qol: "Heart" };

/** מוצר מוצג בסמל, לא בתמונה */
function Pic({ s }: { s: Service }) {
  const t = tpl(s);
  if (t.kind !== "product") return <img src={imgOf(t)} alt="" />;
  return <span className="ph" style={{ background: CATS[t.cat].bg, color: CATS[t.cat].c }}><Icon n={CAT_ICON[t.cat]} s={48} /></span>;
}

export function ActivityCard({ w, p, m, onOpen }: { w: World; p: Person; m: Match; onOpen: () => void }) {
  const x = useT();
  const t = tpl(m.s);
  const a = action(w, p, m);
  const free = seats(m.s);
  const label = a === "join" ? x("להצטרף") : a === "order" ? x("להזמין") : a === "wait" ? x("להמתנה") : a === "swap" ? x("להחליף") : x.b(m.block!.text);
  return (
    <article className="item">
      <div className="pic">
        <Pic s={m.s} />
        <span className="tag cat" style={{ background: CATS[t.cat].bg, color: CATS[t.cat].c }}>{x(CATS[t.cat].short)}</span>
        {m.score >= STRONG && a !== "no" && <span className="tag fit">{x("מתאים לך במיוחד")}</span>}
      </div>
      <div className="bd">
        <h3>{x(t.name)}</h3>
        <p className="whyl">{x.b(m.why)}</p>
        <ul className="meta">
          <li><Icon n="Clock" s={18} />{daysText(x, m.s)}</li>
          <li><Icon n={m.s.walk ? "Footprints" : "House"} s={18} />{m.s.walk ? x("{n} דקות הליכה", { n: m.s.walk }) : x("אצלך בבית")}</li>
          <li><Icon n="ShoppingBasket" s={18} />{t.kind === "product" ? x("{n} נקודות, פעם אחת", { n: ptsOf(m.s) }) : x("{n} נקודות בחודש", { n: perMonth(m.s) })}</li>
          {free !== null && <li><Icon n="Users" s={18} />{free === 0 ? x("הקבוצה מלאה") : free === 1 ? x("מקום פנוי אחד") : x("{n} מקומות פנויים", { n: free })}</li>}
        </ul>
        {a === "swap" && <p className="sm mut">{x("אפשר במקום משהו שבסל")}</p>}
        <Btn v={a === "join" || a === "order" ? "main" : "line"} wide onClick={onOpen} aria-label={`${label}: ${x(t.name)}, ${daysText(x, m.s)}`}>{label}</Btn>
      </div>
    </article>
  );
}
