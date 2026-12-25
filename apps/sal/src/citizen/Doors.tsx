// שש הדלתות של התחומים. משמש את מסך האזרח ואת הדוכן.
import { CATS } from "@sal-ishi/engine/data";
import type { Cat } from "@sal-ishi/engine/types";
import { Icon, IMG } from "../ui/kit";
import { CAT_ICON } from "./ActivityCard";
import { useT } from "./text";

/** תמונה לתחום. למוצרים ולאיכות חיים סמל */
const DOOR: Record<Cat, string | undefined> = { belonging: "games", health_function: "balance", resilience: "give", digital: "phone", prevention_products: undefined, qol: undefined };
const CAT_LIST = Object.keys(CATS) as Cat[];

export function Doors({ cat, count, onPick }: { cat?: Cat; count: (c: Cat) => number; onPick: (c?: Cat) => void }) {
  const x = useT();
  return (
    <div className="doors" role="group" aria-label={x("תחומים")}>
      {CAT_LIST.map((c) => {
        const n = count(c);
        const pic = DOOR[c];
        return (
          <button type="button" key={c} aria-pressed={cat === c} disabled={!n} style={{ background: CATS[c].bg, color: CATS[c].c }} onClick={() => onPick(cat === c ? undefined : c)}>
            {pic ? <img src={IMG[pic]} alt="" /> : <span className="ph"><Icon n={CAT_ICON[c]} s={30} /></span>}
            <b>{x(CATS[c].short)}</b>
            <small>{!n ? x("אין כרגע") : n === 1 ? x("אפשרות אחת") : x("{n} אפשרויות", { n })}</small>
          </button>
        );
      })}
    </div>
  );
}
