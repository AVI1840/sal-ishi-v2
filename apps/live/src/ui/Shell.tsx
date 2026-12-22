import { useState, type ReactNode } from "react";
import { go } from "../nav";
import { Avatar, Icon, Sheet } from "./kit";

type I = [id: string, name: string, icon: string, count?: number];
/** מסגרת של סביבת עבודה: ניווט, מי מחובר, תוכן. בטלפון: ארבעה מסכים למטה, והשאר ב"עוד" */
export function Shell({ base, cur, who, items, foot, children }: { base: string; cur: string; who: { name: string; role: string; first: string; last: string }; items: I[]; foot: string; children: ReactNode }) {
  const [more, setMore] = useState(false);
  const cut = items.length > 5 ? 4 : items.length;
  const rest = items.slice(cut);
  const B = ([id, name, ic, c]: I, hide = false) => (
    <button type="button" key={id} className={hide ? "xtra" : undefined} aria-current={cur === id ? "page" : undefined} onClick={() => { setMore(false); go(`${base}-${id}`); }} title={name}>
      <Icon n={ic} />
      <span className="nm">{name}</span>
      {c !== undefined && <span className="c" aria-label={`${c} פתוחים`}>{c}</span>}
    </button>
  );
  return (
    <div className="ws">
      <nav aria-label="ניווט">
        <div className="who"><Avatar p={who} /><div className="nm"><b>{who.name}</b><small className="mut">{who.role}</small></div></div>
        {items.map((x, i) => B(x, i >= cut))}
        {rest.length > 0 && <button type="button" className="mbtn" aria-current={rest.some((x) => x[0] === cur) ? "page" : undefined} aria-haspopup="dialog" onClick={() => setMore(true)}><Icon n="Menu" /><span className="nm">{rest.find((x) => x[0] === cur)?.[1] ?? "עוד"}</span>{rest.some((x) => x[3] !== undefined) && <span className="c dot"><span className="sr">יש פתוחים</span></span>}</button>}
        <p className="foot nm">{foot}</p>
      </nav>
      <div className="main" tabIndex={0}>{children}</div>
      {more && <Sheet title="עוד מסכים" onClose={() => setMore(false)}><div className="col msheet">{rest.map((x) => B(x))}<p className="sm mut">{foot}</p></div></Sheet>}
    </div>
  );
}
