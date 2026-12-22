import type { ReactNode } from "react";
import { go } from "../nav";
import { Avatar, Icon } from "./kit";

type I = [id: string, name: string, icon: string, count?: number];
/** מסגרת של סביבת עבודה: ניווט, מי מחובר, תוכן */
export function Shell({ base, cur, who, items, foot, children }: { base: string; cur: string; who: { name: string; role: string; first: string; last: string }; items: I[]; foot: string; children: ReactNode }) {
  return (
    <div className="ws">
      <nav aria-label="ניווט">
        <div className="who"><Avatar p={who} /><div className="nm"><b>{who.name}</b><small className="mut">{who.role}</small></div></div>
        {items.map(([id, name, ic, c]) => (
          <button type="button" key={id} ref={cur === id ? (e) => e?.scrollIntoView({ block: "nearest", inline: "nearest" }) : undefined} aria-current={cur === id ? "page" : undefined} onClick={() => go(`${base}-${id}`)} title={name}>
            <Icon n={ic} />
            <span className="nm">{name}</span>
            {c !== undefined && <span className="c" aria-label={`${c} פתוחים`}>{c}</span>}
          </button>
        ))}
        <p className="foot nm">{foot}</p>
      </nav>
      <div className="main" tabIndex={-1}>{children}</div>
    </div>
  );
}
