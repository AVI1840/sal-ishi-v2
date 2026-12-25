import { useState } from "react";
import { allTpl } from "@sal-ishi/engine/catalog";
import { CATS, FLOOR, SMALL } from "@sal-ishi/engine/data";
import { CARE, ROUTE, STAGE } from "@sal-ishi/engine/care";
import { breadthOf, kpis, levels, routes, stages } from "@sal-ishi/engine/kpi";
import type { Policy, World } from "@sal-ishi/engine/types";
import { pct } from "@sal-ishi/engine/util";
import { act, useCalc } from "../store";
import { Btn, Icon, Tag } from "../ui/kit";

/** מדדי ההפעלה: יעד מול מצב, ומה הוכרע */
export function Kpis() {
  const ks = useCalc((x) => kpis(x));
  const ls = useCalc((x) => levels(x));
  const bs = useCalc((x) => breadthOf(x));
  const names = useCalc((x) => new Map(allTpl(x).map((t) => [t.key, t.name])));
  const bad = ks.filter((k) => k.ok === false);
  const thin = bs.flatMap((b) => b.types.filter((t) => t.n < FLOOR).map((t) => ({ ...t, auth: b.auth })));
  return (
    <div className="page">
      <div><h1>{bad.length ? `${bad.length === 1 ? "מדד אחד לא ביעד" : `${bad.length} מדדים לא ביעד`}: ${bad.slice(0, 3).map((k) => k.name).join(", ")}` : "כל המדדים שיש להם יעד עומדים בו"}</h1><p className="mut">מחושב מהפעולות עד היום. יעד שמסומן "הצעה" עוד לא הוכרע.</p></div>
      <div className="card xs"><table className="tb kpt"><thead><tr><th>מדד</th><th>עכשיו</th><th>יעד</th><th className="hide-m">מצב ההחלטה</th></tr></thead><tbody>
        {ks.map((k) => <tr key={k.id}><td><b>{k.name}</b><div className="sm mut">{k.about}</div></td><td className="num">{k.ok === null ? <b>{k.now}</b> : <Tag tone={k.ok ? "green" : "red"}>{k.now}</Tag>}</td><td className="num"><span className="only-m mut">יעד: </span>{k.target}{!k.settled && <span className="only-m mut"> (הצעה)</span>}</td><td className="hide-m">{k.settled ? "הוכרע" : <span className="mut">הצעה</span>}</td></tr>)}
      </tbody></table></div>
      <div className="two">
        <section className="card pad col">
          <h2>לפי רמת סיעוד</h2>
          <p className="mut">רמה 3 היא ניסוי. נמדדים בה גם עומס הליווי ומי צריך מסלול אחר.</p>
          <div className="xs" tabIndex={0} role="region" aria-label="לפי רמת סיעוד"><table className="tb"><thead><tr><th>רמה</th><th>אנשים</th><th>מימוש</th><th>שיחות בחודש לאדם</th><th>יוצאים יותר מהבית</th><th>נפגשים יותר</th><th>רמזור אדום</th><th>מסלול אחר</th></tr></thead><tbody>
            {ls.map((l) => <tr key={l.level}><th scope="row" style={{ color: "var(--ink)" }}>{l.level}</th><td className="num">{l.n}</td><td className="num">{pct(l.util)}</td><td className="num">{l.calls.toFixed(1)}</td><td className="num">{l.out === null ? "מעט נתונים" : pct(l.out)}</td><td className="num">{l.people === null ? "מעט נתונים" : pct(l.people)}</td><td className="num">{pct(l.red)}</td><td className="num">{pct(l.other)}</td></tr>)}
          </tbody></table></div>
        </section>
        <section className="card pad col">
          <h2>{thin.length ? `${thin.length} סוגי שירות עם פחות משלושה מפעילים` : "שלושה מפעילים לכל סוג שירות"}</h2>
          {bs.map((b) => <p key={b.auth} className="mut">{b.auth}: {b.cats.map((c) => `${CATS[c.c].short} ${c.n}`).join(", ")} סוגי שירות.</p>)}
          <ul className="facts">{thin.map((t) => <li key={t.auth + t.key}><Icon n="Store" s={18} /><span>{names.get(t.key)}: {t.n === 1 ? "מפעיל אחד" : `${t.n} מפעילים`}</span></li>)}</ul>
        </section>
      </div>
      <Escort />
    </div>
  );
}
const some = (x: number | null, f: (n: number) => string = String) => (x === null ? `פחות מ-${SMALL}` : f(x));
/** ליווי והתפתחות: מה נמדד בניסוי, ואיפה נמצאים האנשים. אין פילוח לפי מלווה */
function Escort() {
  const rs = useCalc((x) => routes(x));
  const ss = useCalc((x) => stages(x));
  const trial = rs.some((r) => r.id !== "none");
  return (
    <>
      <section className="card pad col">
        <h2>{trial ? "הניסוי: ליווי מלא מול ליווי מדורג" : "זמן ליווי"}</h2>
        <p className="mut">{trial ? "השיוך נקבע לפי מזהה בשיחת ההיכרות, ואף אחד לא בוחר אותו. 30 הימים האחרונים." : "הניסוי עוד לא הופעל. 30 הימים האחרונים."} דקות בלי כיסוי גבוה הן הערכת חסר.</p>
        <div className="xs" tabIndex={0} role="region" aria-label="מסלולי ליווי"><table className="tb"><thead><tr><th>מסלול</th><th>אנשים</th><th>דקות ליווי לאדם בחודש</th><th>ימי קשר שנרשם בהם זמן</th><th>מימוש הסל</th><th>כבר בליווי מצומצם</th><th>חזרו לליווי מלא</th></tr></thead><tbody>
          {rs.map((r) => <tr key={r.id}><th scope="row" style={{ color: "var(--ink)" }}>{r.id === "none" ? "לא בניסוי" : ROUTE[r.id].name}</th><td className="num">{r.n || `פחות מ-${SMALL}`}</td><td className="num">{some(r.min, (n) => n.toFixed(0))}</td><td className="num">{some(r.cover, pct)}</td><td className="num">{some(r.util, pct)}</td><td className="num">{some(r.light)}</td><td className="num">{some(r.back)}</td></tr>)}
        </tbody></table></div>
      </section>
      <section className="card pad col">
        <h2>שלבי ההתפתחות לפי שכונה</h2>
        <p className="mut">הערכה של המלוות, לעבודה שוטפת. התוצאות נמדדות בשש השאלות, לא כאן. מי שבתוכנית חודש לפחות.</p>
        <div className="xs" tabIndex={0} role="region" aria-label="שלבים לפי שכונה"><table className="tb"><thead><tr><th>שכונה</th>{([1, 2, 3, 4] as const).map((n) => <th key={n}>{n}. {STAGE[n].name}</th>)}<th>בלי שלב</th><th>סימן לנסיגה</th><th>לא עודכן בזמן</th></tr></thead><tbody>
          {ss.map((s) => <tr key={s.nb}><th scope="row" style={{ color: "var(--ink)" }}>{s.name}</th>{s.by.map((x, i) => <td key={i} className="num">{some(x)}</td>)}<td className="num">{some(s.none)}</td><td className="num">{some(s.down)}</td><td className="num">{some(s.late)}</td></tr>)}
        </tbody></table></div>
      </section>
    </>
  );
}

const F: [Exclude<keyof Policy, "halfTo">, string, "pct" | "whole" | "n", string][] = [
  ["discComp", "הנחה שמלווה מאשרת לבד", "whole", "אחוז מהמחיר"], ["discMgr", "הנחה שרכז מאשר", "whole", "אחוז מהמחיר. מעבר לזה, הרמה הארצית"], ["discShare", "כמה מהאנשים יכולים לקבל הנחה", "pct", "מתוך המשתתפים בשכונה"],
  ["meal12", "ארוחות חמות, רמות 1 ו-2", "pct", "מתוך המשתתפים ברמות האלה"], ["meal3", "ארוחות חמות, רמה 3", "pct", "מתוך המשתתפים ברמה 3"], ["mealWeeks", "ארוחות חמות: כמה שבועות", "n", "ואז בחינה מחדש"],
  ["contrib", "נקודות לכל תרומה לקהילה", "n", "מתקציב הקהילה"], ["contribCap", "תקרת נקודות תרומה בחודש", "n", "לאדם"],
  ["reviewAfter", "בחינה משותפת למי שלא משתתף", "n", "ימים מההצטרפות"], ["w3", "משקל רמה 3 בעומס", "n", "ריק: 1.45"], ["lightW", "משקל ליווי מצומצם בעומס", "n", "ריק: 1"],
  ["stepShare", "ניסוי: כמה מהמצטרפים במסלול המדורג", "pct", "ריק: אין ניסוי. חל רק על מצטרפים חדשים"], ["lightAfter", "ליווי מצומצם: מתי אפשר", "n", "ימים מההצטרפות"], ["lightEvery", "ליווי מצומצם: שיחה כל", "n", "ימים"], ["backUse", "חזרה לליווי מלא מתחת לשימוש של", "pct", "ריק: הדגל האדום"],
  ["stageEvery", "עדכון שלב התפתחות כל", "n", "ימים. ריק: בלי תזכורת"], ["stageReg", "שלב 3: הגעות בשבוע", "n", "להצעה בלבד"], ["stageWeeks", "שלב 4: שבועות של שגרה", "n", "להצעה בלבד"],
  ["rollover", "כמה מהיתרה עובר לחודש הבא", "pct", "ריק: לא עובר"], ["realize", "יעד מימוש המלצות", "pct", ""], ["retain", "יעד שימור מלוות", "pct", "בשנה"], ["sugDays", "תשובה להצעה מהשטח", "n", "ימים"],
];
/** ערכים שהכלל לא עובד בלעדיהם. אפשר לשנות, לא למחוק */
const NEED: string[] = ["lightAfter", "lightEvery", "stageReg", "stageWeeks"];
/** מה שעוד לא הוכרע. ערך ריק משאיר את הכלל כבוי */
export function PolicyView({ w, can = true }: { w: World; can?: boolean }) {
  const [x, setX] = useState<Partial<Record<(typeof F)[number][0], string>>>({});
  const cur = (k: (typeof F)[number][0], u: string) => { const v = w.rules.policy[k]; return v === null ? "" : String(u === "pct" ? Math.round(v * 100) : v); };
  const parse = (s: string, u: string) => { const v = Number(s); return s.trim() === "" || !Number.isFinite(v) || v < 0 ? null : u === "pct" ? v / 100 : v; };
  const [half, setHalf] = useState(w.rules.policy.halfTo ?? "");
  const ch = F.filter(([k, , u]) => x[k] !== undefined && x[k] !== cur(k, u) && !(NEED.includes(k) && !(Number(x[k]) > 0)));
  const hc = half !== (w.rules.policy.halfTo ?? "");
  const HALF = { "": "עוד לא נקבע", full: CARE.full.name, light: CARE.light.name } as Record<string, string>;
  return (
    <section className="card pad col">
      <div><h2>ערכים שהמדינה קובעת לפני הפעלה</h2><p className="mut">ערך ריק: הכלל כבוי, או שהבקשה עולה לרמה הארצית. ערך שמופיע כאן אפשר לשנות.</p></div>
      <ul>{F.map(([k, name, u, note]) => <li key={k} className="row sp" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}><label htmlFor={`pl-${k}`} className="grow"><b>{name}</b>{note && <span className="sm mut" style={{ display: "block" }}>{note}</span>}</label><span className="row" style={{ gap: 6 }}><input id={`pl-${k}`} disabled={!can} className="inp" type="number" step="any" min={0} style={{ width: 92 }} placeholder="לא נקבע" value={x[k] ?? cur(k, u)} onChange={(e) => setX({ ...x, [k]: e.target.value })} /><span className="mut" style={{ width: 14 }}>{u === "n" ? "" : "%"}</span></span></li>)}<li className="row sp" style={{ padding: "8px 0" }}><label htmlFor="pl-half" className="grow"><b>ברירת המחדל אחרי חצי שנה</b><span className="sm mut" style={{ display: "block" }}>למי שלא בניסוי. עד שייקבע, בוחרים יחד</span></label><select id="pl-half" disabled={!can} className="inp" style={{ width: 160 }} value={half} onChange={(e) => setHalf(e.target.value)}>{Object.entries(HALF).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></li></ul>
      {can && (ch.length > 0 || hc) && <div className="ask" role="status" style={{ background: "var(--tint)" }}><h3>מה ישתנה אם שומרים</h3><ul>{ch.map(([k, n, u]) => <li key={k}>{n}: {cur(k, u) || "לא נקבע"} ← {x[k] || "לא נקבע"}</li>)}{hc && <li>אחרי חצי שנה: {HALF[w.rules.policy.halfTo ?? ""]} ← {HALF[half]}</li>}</ul></div>}
      {can && <div className="row wrap"><Btn v="main" disabled={!ch.length && !hc} onClick={() => { act({ t: "rules", rules: { policy: { ...w.rules.policy, halfTo: (half || null) as World["rules"]["policy"]["halfTo"], ...Object.fromEntries(ch.map(([k, , u]) => [k, parse(x[k]!, u)])) } }, label: `נקבעו ערכים, גרסה ${w.rules.version + 1}: ${[...ch.map(([k, n]) => `${n} ${x[k] || "בוטל"}`), ...(hc ? [`אחרי חצי שנה: ${HALF[half]}`] : [])].join(", ")}` }); setX({}); }}>לשמור כגרסה {w.rules.version + 1}</Btn>{(ch.length > 0 || hc) && <Btn onClick={() => { setX({}); setHalf(w.rules.policy.halfTo ?? ""); }}>לבטל</Btn>}</div>}
    </section>
  );
}
