import { useState } from "react";
import { CATS, FLOOR, T } from "../engine/data";
import { breadthOf, kpis, levels } from "../engine/kpi";
import type { Policy, World } from "../engine/types";
import { pct } from "../engine/util";
import { act, useCalc } from "../store";
import { Btn, Icon, Tag } from "../ui/kit";

/** מדדי ההפעלה: יעד מול מצב, ומה הוכרע */
export function Kpis() {
  const ks = useCalc((x) => kpis(x));
  const ls = useCalc((x) => levels(x));
  const bs = useCalc((x) => breadthOf(x));
  const bad = ks.filter((k) => k.ok === false);
  const thin = bs.flatMap((b) => b.types.filter((t) => t.n < FLOOR).map((t) => ({ ...t, auth: b.auth })));
  return (
    <div className="page">
      <div><h1>{bad.length ? `${bad.length === 1 ? "מדד אחד לא ביעד" : `${bad.length} מדדים לא ביעד`}: ${bad.slice(0, 3).map((k) => k.name).join(", ")}` : "כל המדדים שיש להם יעד עומדים בו"}</h1><p className="mut">מחושב מהפעולות עד היום. יעד שמסומן "הצעה" עוד לא הוכרע.</p></div>
      <div className="card xs"><table className="tb"><thead><tr><th>מדד</th><th>עכשיו</th><th>יעד</th><th className="hide-m">מצב ההחלטה</th></tr></thead><tbody>
        {ks.map((k) => <tr key={k.id}><td><b>{k.name}</b><div className="sm mut">{k.about}</div></td><td className="num">{k.ok === null ? <b>{k.now}</b> : <Tag tone={k.ok ? "green" : "red"}>{k.now}</Tag>}</td><td className="num">{k.target}</td><td className="hide-m">{k.settled ? "הוכרע" : <span className="mut">הצעה</span>}</td></tr>)}
      </tbody></table></div>
      <div className="two">
        <section className="card pad col">
          <h2>לפי רמה</h2>
          <p className="mut">רמה 3 היא ניסוי. נמדדים בה גם עומס הליווי ומי צריך מסלול אחר.</p>
          <div className="xs" tabIndex={0} role="region" aria-label="לפי רמה"><table className="tb"><thead><tr><th>רמה</th><th>אנשים</th><th>מימוש</th><th>שיחות בחודש לאדם</th><th>יוצאים יותר מהבית</th><th>נפגשים יותר</th><th>רמזור אדום</th><th>מסלול אחר</th></tr></thead><tbody>
            {ls.map((l) => <tr key={l.level}><th scope="row" style={{ color: "var(--ink)" }}>{l.level}</th><td className="num">{l.n}</td><td className="num">{pct(l.util)}</td><td className="num">{l.calls.toFixed(1)}</td><td className="num">{l.out === null ? "מעט נתונים" : pct(l.out)}</td><td className="num">{l.people === null ? "מעט נתונים" : pct(l.people)}</td><td className="num">{pct(l.red)}</td><td className="num">{pct(l.other)}</td></tr>)}
          </tbody></table></div>
        </section>
        <section className="card pad col">
          <h2>{thin.length ? `${thin.length} סוגי שירות עם פחות משלושה מפעילים` : "שלושה מפעילים לכל סוג שירות"}</h2>
          {bs.map((b) => <p key={b.auth} className="mut">{b.auth}: {b.cats.map((c) => `${CATS[c.c].short} ${c.n}`).join(", ")} סוגי שירות.</p>)}
          <ul className="facts">{thin.map((t) => <li key={t.auth + t.key}><Icon n="Store" s={18} /><span>{T[t.key]!.name}: {t.n === 1 ? "מפעיל אחד" : `${t.n} מפעילים`}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

const F: [keyof Policy, string, "pct" | "whole" | "n", string][] = [
  ["discComp", "הנחה שמלווה מאשרת לבד", "whole", "אחוז מהמחיר"], ["discMgr", "הנחה שרכז מאשר", "whole", "אחוז מהמחיר. מעבר לזה, הרמה הארצית"], ["discShare", "כמה מהאנשים יכולים לקבל הנחה", "pct", "מתוך המשתתפים בשכונה"],
  ["meal12", "ארוחות חמות, רמות 1 ו-2", "pct", "מתוך המשתתפים ברמות האלה"], ["meal3", "ארוחות חמות, רמה 3", "pct", "מתוך המשתתפים ברמה 3"], ["mealWeeks", "ארוחות חמות: כמה שבועות", "n", "ואז בחינה מחדש"],
  ["contrib", "נקודות לכל תרומה לקהילה", "n", "מתקציב הקהילה"], ["contribCap", "תקרת נקודות תרומה בחודש", "n", "לאדם"],
  ["reviewAfter", "בחינה משותפת למי שלא משתתף", "n", "ימים מההצטרפות"], ["w3", "משקל רמה 3 בעומס", "n", "ריק: 1.45"], ["lightW", "משקל מי שמנהל לבד בעומס", "n", "ריק: 1"],
  ["rollover", "כמה מהיתרה עובר לחודש הבא", "pct", "ריק: לא עובר"], ["realize", "יעד מימוש המלצות", "pct", ""], ["retain", "יעד שימור מלוות", "pct", "בשנה"], ["sugDays", "תשובה להצעה מהשטח", "n", "ימים"],
];
/** מה שעוד לא הוכרע. ערך ריק משאיר את הכלל כבוי */
export function PolicyView({ w }: { w: World }) {
  const [x, setX] = useState<Partial<Record<keyof Policy, string>>>({});
  const cur = (k: keyof Policy, u: string) => { const v = w.rules.policy[k]; return v === null ? "" : String(u === "pct" ? Math.round(v * 100) : v); };
  const parse = (s: string, u: string) => { const v = Number(s); return s.trim() === "" || !Number.isFinite(v) || v < 0 ? null : u === "pct" ? v / 100 : v; };
  const ch = F.filter(([k, , u]) => x[k] !== undefined && x[k] !== cur(k, u));
  return (
    <section className="card pad col">
      <div><h2>פרמטרים שעוד לא הוכרעו</h2><p className="mut">ערך שמופיע כאן הוא הצעה לדיון. ערך ריק: הכלל כבוי, או שהבקשה עולה לרמה הארצית. מה שהוכרע, כמו 500 נקודות, 0, 20 ו-50 אחוז, לא נמצא כאן.</p></div>
      <ul>{F.map(([k, name, u, note]) => <li key={k} className="row sp" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}><label htmlFor={`pl-${k}`} className="grow"><b>{name}</b>{note && <span className="sm mut" style={{ display: "block" }}>{note}</span>}</label><span className="row" style={{ gap: 6 }}><input id={`pl-${k}`} className="inp" type="number" step="any" min={0} style={{ width: 92 }} placeholder="לא נקבע" value={x[k] ?? cur(k, u)} onChange={(e) => setX({ ...x, [k]: e.target.value })} /><span className="mut" style={{ width: 14 }}>{u === "n" ? "" : "%"}</span></span></li>)}</ul>
      <div className="row wrap"><Btn v="main" disabled={!ch.length} onClick={() => { act({ t: "rules", rules: { policy: { ...w.rules.policy, ...Object.fromEntries(ch.map(([k, , u]) => [k, parse(x[k]!, u)])) } }, label: `נקבעו ערכים, גרסה ${w.rules.version + 1}: ${ch.map(([k, n]) => `${n} ${x[k] || "בוטל"}`).join(", ")}` }); setX({}); }}>לשמור כגרסה {w.rules.version + 1}</Btn>{ch.length > 0 && <Btn onClick={() => setX({})}>לבטל</Btn>}</div>
    </section>
  );
}
