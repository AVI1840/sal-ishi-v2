import { useState } from "react";
import { allTpl } from "@sal-ishi/engine/catalog";
import { capOf, live, tpl } from "@sal-ishi/engine/core";
import { BARRIERS, BARRIER_IDS, BASE, CATS, CAT_IDS, COST, FIRST_DAYS, FLOOR, SMALL, TPL, WALLET } from "@sal-ishi/engine/data";
import { fair, OVER, overs, ready } from "@sal-ishi/engine/fit";
import { ranked } from "@sal-ishi/engine/match";
import { byNb, cell, change, needs, outcome, scale, supply, trend, works, type Need } from "@sal-ishi/engine/metrics";
import type { BarrierId, Rules, World } from "@sal-ishi/engine/types";
import { dm, DOWS, num, pct, rel } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, useCalc, useWorld } from "../store";
import { Btn, Icon, Tag, Trend } from "../ui/kit";
import { Shell } from "../ui/Shell";
import { Kpis, PolicyView } from "./Kpis";

export function State({ view }: { view: string }) {
  const w = useWorld();
  const n = useCalc((x) => needs(x).length);
  return (
    <Shell
      base="state" cur={view || "now"} who={{ name: "מטה התוכנית", role: "נתונים מצטברים", first: "מ", last: "" }}
      items={[["now", "תמונת מצב", "Gauge", n || undefined], ["supply", "היצע וחוסרים", "LayoutGrid"], ["kpis", "מדדים", "Target"], ["works", "תוצאות", "ChartNoAxesColumn"], ["scale", "הרחבה", "Expand"], ["rules", "כללים ובקרה", "SlidersHorizontal"]]}
      foot={`בלי שמות ובלי תיקים. קבוצה של פחות מ-${SMALL} אנשים לא מוצגת.`}
    >
      {view === "supply" ? <Supply w={w} /> : view === "kpis" ? <Kpis /> : view === "works" ? <Works w={w} /> : view === "scale" ? <Scale /> : view === "rules" ? <RulesView w={w} /> : <Now w={w} />}
    </Shell>
  );
}

function Now({ w }: { w: World }) {
  const d = useCalc((x) => {
    const nb = byNb(x);
    const n = nb.reduce((a, b) => a + b.n, 0);
    const avg = (f: (b: (typeof nb)[number]) => number) => nb.reduce((a, b) => a + f(b) * b.n, 0) / n;
    return { nb, n, util: avg((b) => b.util), prev: avg((b) => b.prev), act: nb.reduce((a, b) => a + b.active, 0), late: nb.reduce((a, b) => a + b.late, 0), low: nb.reduce((a, b) => a + b.low, 0), first: Math.round(avg((b) => b.first)), tr: trend(x), ns: needs(x) };
  });
  const [o, setO] = useState<string | null>(d.ns[0]?.key ?? null);
  const worst = [...d.nb].sort((a, b) => a.util - b.util)[0]!;
  const gap = Math.round((w.rules.target - d.util) * 100);
  const diff = Math.round((d.util - d.prev) * 100);
  return (
    <div className="page">
      <div>
        <p className="mut">{d.nb.length === 5 ? "חמש" : d.nb.length} שכונות, {num(d.n)} משתתפים. {dm(w.day)}</p>
        <h1 className="lead">{gap > 0 ? `הסל מנוצל ב-${pct(d.util)}, ${gap} נקודות אחוז מתחת ליעד. הפער הגדול ביותר ב${worst.name}.` : `הסל מנוצל ב-${pct(d.util)}, ביעד. הכי נמוך ב${worst.name}: ${pct(worst.util)}.`}{d.ns.length ? ` ${d.ns.length === 1 ? "החלטה אחת מחכה." : `${d.ns.length} החלטות מחכות.`}` : ""}</h1>
      </div>
      <dl className="kp">
        <div><dt>פעילים</dt><dd>{pct(d.act / d.n)}<small>שתי הגעות או יותר ב-30 יום</small></dd></div>
        <div><dt>ניצול הסל</dt><dd>{pct(d.util)}<small>{diff === 0 ? "ללא שינוי בארבעה שבועות" : `${diff > 0 ? "עלייה" : "ירידה"} של ${Math.abs(diff)} נק׳ בארבעה שבועות`}</small></dd></div>
        <div><dt>ימים עד שירות ראשון</dt><dd>{d.first}<small>חציון. היעד: עד {FIRST_DAYS}</small></dd></div>
        <div><dt>פניות באיחור</dt><dd>{cell(d.late)}<small>מעבר ל-{w.rules.sla} ימי עבודה</small></dd></div>
      </dl>
      <div className="two">
        <section className="col">
          <h2>דורש החלטה</h2>
          {d.ns.length ? d.ns.map((n) => <Card key={n.key} n={n} open={o === n.key} toggle={() => setO(o === n.key ? null : n.key)} />) : <div className="card pad"><b>אין החלטות פתוחות.</b><p className="mut">כרטיס חדש ייפתח כשחוסר, עומס או ביטולים יעברו את הסף.</p></div>}
        </section>
        <div className="col" style={{ gap: 22 }}>
          {w.decisions.length > 0 && (
            <section className="col">
              <h2>בביצוע</h2>
              <ul className="card" style={{ padding: "4px 18px" }}>
                {w.decisions.slice().reverse().map((x) => { const r = outcome(w, x); return (
                  <li key={x.id} style={{ padding: "13px 0", borderBottom: "1px solid var(--line)" }}>
                    <div className="row sp"><b>{x.title}</b><Tag tone={r.state.startsWith("נפתח") || r.state === "בתפקיד" ? "green" : "blue"}>{r.state}</Tag></div>
                    <p className="sm mut">{r.now ? `אז: ${r.before}. עכשיו: ${r.now}. ` : ""}אחראי: {x.owner}. בדיקה {dm(x.check)}.</p>
                  </li>); })}
              </ul>
            </section>
          )}
          <section className="card pad col">
            <h2>ניצול הסל, 12 שבועות</h2>
            <Trend data={d.tr.map((x) => ({ x: dm(x.d), y: x.u }))} target={w.rules.target} label={`ניצול הסל לאורך 12 שבועות, מ-${pct(d.tr[0]!.u)} ל-${pct(d.util)}. היעד ${pct(w.rules.target)}`} />
          </section>
          <section className="card xs">
            <table className="tb">
              <caption className="sr">השכונות</caption>
              <thead><tr><th>שכונה</th><th style={{ width: "36%" }}>ניצול</th><th>למלווה</th><th>דגל אדום</th></tr></thead>
              <tbody>{d.nb.slice().sort((a, b) => a.util - b.util).map((b) => (
                <tr key={b.id}><td><b>{b.name}</b><div className="sm mut">{b.n} אנשים</div></td>
                  <td><div className="ub"><div className="bar"><i style={{ width: pct(b.util) }} /><u style={{ insetInlineStart: pct(w.rules.target) }} /></div><span className="num">{pct(b.util)}</span></div></td>
                  <td className="num">{b.load > w.rules.caseload ? <Tag tone="red">{b.load}</Tag> : b.load}</td><td className="num">{cell(b.low)}</td></tr>))}</tbody>
            </table>
          </section>
          <p className="sm mut">דגל אדום: פחות מ-{pct(w.rules.redFlag)} ניצול ב-30 יום. בסך הכול {cell(d.low)} אנשים, וכל אחד מהם כבר ברשימה של המלווה שלו.</p>
        </div>
      </div>
    </div>
  );
}
function Card({ n, open, toggle }: { n: Need; open: boolean; toggle: () => void }) {
  return (
    <article className="dec">
      <button type="button" aria-expanded={open} onClick={toggle}><b>{n.title}</b><span>{n.why}</span><Icon n={open ? "ChevronUp" : "ChevronDown"} /></button>
      {open && (
        <div className="bd">
          <dl>{n.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>
          <p><b>אם מאשרים: </b>{n.then}</p>
          <p className="sm mut">עלות: {n.cost}. ביצוע: {n.owner}.</p>
          <div className="row wrap"><Btn v="main" onClick={() => act({ t: "decide", key: n.key, choice: "yes" })}>{n.yes}</Btn><Btn onClick={() => act({ t: "decide", key: n.key, choice: "later" })}>לחזור לזה בעוד שבועיים</Btn></div>
        </div>
      )}
    </article>
  );
}

function Supply({ w }: { w: World }) {
  const rows = useCalc((x) => supply(x));
  const bad = rows.find((r) => !r.ok) ?? rows[0]!;
  const [sel, setSel] = useState(`${bad.nb}|${bad.cat}`);
  const [nb, cat] = sel.split("|");
  const at = rows.find((r) => r.nb === nb && r.cat === cat)!;
  const list = w.services.filter((s) => s.nb === nb && s.status !== "closed" && tpl(s).cat === cat);
  const miss = allTpl(w).filter((t) => t.cat === cat && BASE(t) && !w.services.some((s) => s.nb === nb && s.tpl === t.key));
  const short = rows.filter((r) => !r.ok).length;
  const tight = rows.filter((r) => r.ok && r.wait >= SMALL).length;
  const name = w.nbs.find((x) => x.id === nb)!.name;
  return (
    <div className="page">
      <div><h1>{short ? `ב-${short} מקומות אין מספיק שירותים` : "בכל שכונה יש את המינימום"}{tight ? `, וב-${tight} יש תור` : ""}</h1><p className="mut">הדרישה: לפחות {FLOOR} שירותים קבועים בכל תחום ובכל שכונה. מספר המפעילים לכל סוג שירות מופיע במסך המדדים.</p></div>
      <div className="card xs" style={{ padding: 8 }}>
        <table className="tb mx" >
          <caption className="sr">היצע לפי שכונה ותחום</caption>
          <thead><tr><th>שכונה</th>{CAT_IDS.map((c) => <th key={c}>{CATS[c].short}</th>)}</tr></thead>
          <tbody>{live(w).map((n) => (
            <tr key={n.id}><th scope="row" style={{ color: "var(--ink)" }}>{n.name}</th>
              {CAT_IDS.map((c) => { const r = rows.find((x) => x.nb === n.id && x.cat === c)!; const k = `${n.id}|${c}`; const need = FLOOR; return (
                <td key={c}><button type="button" className={`cel ${!r.ok ? "n" : r.wait >= SMALL ? "w" : ""}`} aria-pressed={sel === k} onClick={() => setSel(k)}><span className="sr">{n.name}, {CATS[c].name}: </span>
                  <b className="num">{r.ok ? r.n : `${r.n} מ-${need}`}</b><small>{!r.ok ? <>חסר{r.asked ? <span className="lg">, {cell(r.asked)} ביקשו</span> : ""}</> : r.wait ? <>{cell(r.wait)}<span className="lg"> מחכים</span><span className="shrt"> בתור</span></> : c === "prevention_products" ? <span className="lg">זמין</span> : <span className="lg">{pct(r.taken / Math.max(1, r.seats))} תפוס</span>}</small></button></td>); })}
            </tr>))}</tbody>
        </table>
      </div>
      <section className="card pad col">
        <h2>{name}, {CATS[at.cat].name}</h2>
        <div className="xs"><table className="tb"><thead><tr><th>שירות</th><th>מתי</th><th className="hide-m">מפעיל</th><th>תפוסה</th></tr></thead><tbody>
          {list.map((s) => <tr key={s.id}><td><b>{tpl(s).name}</b></td><td className="num">{s.hour ? `${s.days.map((d) => DOWS[d]).join(" ")} ${s.hour}` : "לפי הזמנה"}</td><td className="hide-m mut">{s.provider}</td><td className="num">{s.opened > w.day ? <Tag tone="blue">נפתח {dm(s.opened)}</Tag> : tpl(s).kind === "product" ? "ללא הגבלה" : `${s.taken}/${capOf(s)}`}</td></tr>)}
          {miss.map((t) => <tr key={t.key}><td><b>{t.name}</b></td><td colSpan={2} className="mut">לא קיים בשכונה</td><td>{w.asked[`${nb}|${t.key}`] ? <Tag tone="red">{cell(w.asked[`${nb}|${t.key}`]!)} ביקשו</Tag> : <span className="mut">אין ביקוש</span>}</td></tr>)}
        </tbody></table></div>
        {(!at.ok || at.wait >= SMALL) && <div><Btn icon="ArrowLeft" onClick={() => go("state-now")}>להחלטות הפתוחות</Btn></div>}
      </section>
    </div>
  );
}

function Change() {
  const c = useCalc((x) => change(x));
  const best = [...c.rows].sort((a, b) => b.up - a.up)[0]!;
  const bars: [string, "up" | "same" | "down", string][] = [["השתפר", "up", "#11705F"], ["נשמר", "same", "#C3CAD4"], ["ירד", "down", "#B4543F"]];
  return (
    <>
      <div><h1>{c.two >= SMALL ? `${pct(best.up)} ${best.q.more} מאשר בכניסה לתוכנית` : "עוד אין מספיק מדידות חוזרות"}</h1><p className="mut">אותן שש שאלות בכניסה ואחרי שלושה חודשים. {num(c.two)} אנשים נמדדו פעמיים.</p></div>
      <div className="two">
        <section className="card pad col">
          <div className="row sp wrap"><h2>מה השתנה אצל אנשים</h2><span className="row sm">{bars.map((b) => <span key={b[0]} className="row" style={{ gap: 5 }}><i style={{ width: 11, height: 11, borderRadius: 3, background: b[2] }} />{b[0]}</span>)}</span></div>
          {c.rows.map((r) => (
            <div key={r.q.id} className="chg"><span>{r.q.name}</span>
              <div className="stack" role="img" aria-label={`${r.q.name}: השתפר ${pct(r.up)}, נשמר ${pct(r.same)}, ירד ${pct(r.down)}`}>{bars.map((b) => <i key={b[0]} style={{ width: pct(r[b[1]]), background: b[2] }}>{r[b[1]] > 0.09 && <em style={{ color: b[1] === "same" ? "#1A385B" : "#fff" }}>{pct(r[b[1]])}</em>}</i>)}</div>
            </div>
          ))}
        </section>
        <div className="col" style={{ gap: 18 }}>
          <section className="card pad col">
            <h2>מי שמגיע יותר, משתפר יותר</h2>
            <div><table className="tb"><thead><tr><th>השתפרו ב</th><th>מגיעים פעמיים בשבוע<br />({c.hi})</th><th>פחות<br />({c.lo})</th></tr></thead><tbody>
              {c.rows.map((r) => <tr key={r.q.id}><th scope="row" style={{ color: "var(--ink)" }}>{r.q.name}</th><td className="num"><b>{c.hi >= SMALL ? pct(r.hi) : "מעט נתונים"}</b></td><td className="num">{c.lo >= SMALL ? pct(r.lo) : "מעט נתונים"}</td></tr>)}
            </tbody></table></div>
            <p className="sm mut">זה קשר ולא סיבה. לטענה על השפעה צריך קבוצת השוואה שנבחרת לפני הפתיחה, למשל שכונות שמצטרפות בשלב הבא.</p>
          </section>
          <section className="card pad"><dl className="mini">
            <div><dt>נמדדו בכניסה</dt><dd className="num">{pct(c.t0 / c.people)}</dd></div>
            <div><dt>נמדדו שוב, מתוך מי שהגיע מועדם</dt><dd className="num">{pct(c.two / Math.max(1, c.due))}</dd></div>
            <div><dt>התחילו פעילות גופנית, מתוך {num(c.still)} שלא עשו כלל</dt><dd className="num">{pct(c.began / Math.max(1, c.still))}</dd></div>
          </dl></section>
        </div>
      </div>
    </>
  );
}

function Works({ w }: { w: World }) {
  const [b, setB] = useState<BarrierId | null>("fall");
  const xs = useCalc((x) => works(x, b), [b]);
  const ok = xs.filter((x) => x.n >= 10);
  const few = xs.filter((x) => x.n < 10 && x.n > 0).length;
  // משווים רק שירותים שמחליפים זה את זה, כלומר מאותו תחום
  let hi = ok[0], lo = ok[ok.length - 1], top = 0;
  for (const a of ok) for (const c of ok) if (a.t.goals[0] === c.t.goals[0] && a.t.cat === c.t.cat && a.n >= 15 && c.n >= 15 && a.rate - c.rate > top) [hi, lo, top] = [a, c, a.rate - c.rate];
  return (
    <div className="page">
      <Change />
      <div><h2 style={{ fontSize: 23 }}>מה מחזיק אנשים לאורך זמן, ואת מי</h2><p className="mut">התמדה: עדיין מגיעים אחרי שמונה שבועות, מתוך מי שהתחילו לפני כן</p></div>
      <div className="chips" role="group" aria-label="לפי קושי">
        <button type="button" className="chip" aria-pressed={!b} onClick={() => setB(null)}>כולם</button>
        {BARRIER_IDS.map((x) => <button type="button" key={x} className="chip" aria-pressed={b === x} onClick={() => setB(x)}>{BARRIERS[x].about}</button>)}
      </div>
      {hi && lo && hi !== lo && <p className="lead" style={{ fontSize: 22 }}>{CATS[hi.t.cat].name}{b ? `, כשיש ${BARRIERS[b].about}` : ""}: {pct(hi.rate)} מתמידים ב{hi.t.short} לעומת {pct(lo.rate)} ב{lo.t.short}.</p>}
      <section className="card pad">
        {ok.map((x) => <div className="hbar" key={x.t.key}><b>{x.t.short}</b><span className="bar"><i className={x === hi || x === lo ? "z" : ""} style={{ width: pct(x.rate) }} /></span><span className="num">{pct(x.rate)} <span className="mut sm">מתוך {x.n}</span></span></div>)}
        {!ok.length && <p className="mut">עוד אין מספיק נתונים לקושי הזה.</p>}
        {few > 0 && <p className="sm mut" style={{ marginTop: 10 }}>{few} שירותים עם פחות מ-10 אנשים לא מוצגים.</p>}
      </section>
      <section className="card pad row wrap sp">
        <div className="grow"><h2>{w.rules.learn ? "ההתאמה כבר משתמשת בזה" : "ההתאמה עוד לא משתמשת בזה"}</h2><p className="mut">{w.rules.learn ? "הדירוג מתחשב בהתמדה של אנשים עם אותו קושי." : "היום הדירוג מתחשב בהתמדה הכללית של השירות, בלי הבחנה לפי קושי."} זה קשר ולא סיבה. כדי לדעת מה גורם למה צריך השוואה מבוקרת.</p></div>
        {!w.rules.learn && <Btn onClick={() => go("state-now")}>להחלטה</Btn>}
      </section>
      <Fair />
    </div>
  );
}
const GAP = { fast: "שירות ראשון", kept: "התמדה", open: "היצע פנוי" } as const;
/** האם ההתאמה עובדת לכולם. מוצג לפי קבוצה, בלי קבוצות קטנות, ובלי מלווה או אדם */
function Fair() {
  const xs = useCalc((x) => fair(x));
  const os = useCalc((x) => overs(x));
  const bad = xs.filter((x) => x.gap.length);
  const n = os.reduce((a, x) => a + x.n, 0);
  const c = (v: number | null, hot: boolean) => (v === null ? <span className="mut">מעט נתונים</span> : hot ? <Tag tone="amber">{pct(v)}</Tag> : pct(v));
  return (
    <section className="card pad col">
      <div><h2>{bad.length ? `ההתאמה פחות טובה ל${bad.length === 1 ? "קבוצה אחת" : `-${bad.length} קבוצות`}: ${bad.map((x) => x.name).join(", ")}` : "ההתאמה עובדת באופן דומה לכל הקבוצות"}</h2><p className="mut">מסומן פער של יותר מ-10 נקודות אחוז מכל השאר. פער הוא סיבה לבדוק, לא הוכחה להפליה: לעיתים הסיבה היא מה שאין בשכונה.</p></div>
      <div className="xs" tabIndex={0} role="region" aria-label="הוגנות ההתאמה"><table className="tb"><thead><tr><th>קבוצה</th><th>אנשים</th><th>שירות ראשון תוך 21 יום</th><th>התמידו שמונה שבועות</th><th>לפחות שתי אפשרויות פנויות</th></tr></thead><tbody>
        {xs.map((x) => <tr key={x.dim + x.name}><th scope="row" style={{ color: "var(--ink)" }}>{x.name}<div className="sm mut">{x.dim}</div></th><td className="num">{x.n < SMALL ? `פחות מ-${SMALL}` : num(x.n)}</td>{(["fast", "kept", "open"] as const).map((k) => <td key={k} className="num"><span className="sr">{x.gap.includes(k) ? `פער ב${GAP[k]}: ` : ""}</span>{c(x[k], x.gap.includes(k))}</td>)}</tr>)}
      </tbody></table></div>
      <p className="sm mut">{n ? `מלוות בחרו שירות שלא הומלץ ${n < SMALL ? `פחות מ-${SMALL}` : num(n)} פעמים${n >= SMALL ? `: ${os.filter((x) => x.n >= SMALL).map((x) => `${OVER[x.k]} ${x.n}`).join(", ")}` : ""}.` : "עוד לא נבחר שירות בניגוד להמלצה. כשזה יקרה, כאן רואים כמה פעמים ואם זה החזיק."}</p>
    </section>
  );
}
/** מתי מרחיבים: אותם תנאים לכל שכונה, ומה חוסם */
function Go() {
  const xs = useCalc((x) => ready(x));
  if (!xs.length) return null;
  const go_ = xs.filter((x) => x.go).length;
  return (
    <section className="card pad col">
      <div><h2>{go_ ? `${go_} מתוך ${xs.length} שכונות עומדות בתנאים להרחבה` : "עוד אין שכונה שעומדת בכל התנאים להרחבה"}</h2><p className="mut">שכונה חדשה נפתחת רק כשהקיימות עומדות בתנאים. תנאי שהסף שלו עוד לא נקבע מוצג, ולא חוסם.</p></div>
      <ul className="rows only-m">{xs.map((x) => { const bad = x.cs.filter((c) => c.ok === false); return <li key={x.nb}><div className="grow"><b>{x.name}</b><div className="sm mut">{bad.length ? bad.map((c) => `${c.name}: ${c.now} במקום ${c.need}`).join(". ") : "כל התנאים שנקבע להם סף מתקיימים"}</div></div><Tag tone={bad.length ? "red" : "green"}>{bad.length ? "עוד לא" : "אפשר"}</Tag></li>; })}</ul>
      <div className="xs hide-m" tabIndex={0} role="region" aria-label="תנאי מעבר"><table className="tb"><thead><tr><th>תנאי</th><th>נדרש</th>{xs.map((x) => <th key={x.nb}>{x.name}</th>)}</tr></thead><tbody>
        {xs[0]!.cs.map((c, i) => <tr key={c.k}><th scope="row" style={{ color: "var(--ink)" }}>{c.name}</th><td className="num mut">{c.need}</td>{xs.map((x) => { const v = x.cs[i]!; return <td key={x.nb} className="num">{v.ok === null ? v.now : <Tag tone={v.ok ? "green" : "red"}><span className="sr">{v.ok ? "עומד: " : "לא עומד: "}</span>{v.now}</Tag>}</td>; })}</tr>)}
      </tbody></table></div>
    </section>
  );
}

function Range({ label, v, set, min, max, step, show, note }: { label: string; v: number; set: (n: number) => void; min: number; max: number; step: number; show: string; note?: string }) {
  return <label className="rng"><span className="row sp"><span>{label}</span><b className="num">{show}</b></span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} aria-valuetext={show} />{note && <span className="sm mut">{note}</span>}</label>;
}
const mil = (x: number) => (x >= 1e6 ? `${(x / 1e6).toLocaleString("he-IL", { maximumFractionDigits: x >= 1e8 ? 0 : 1 })} מיליון ₪` : `${num(x)} ₪`);
function Scale() {
  const [people, setP] = useState(16000);
  const [ratio, setR] = useState(75);
  const [util, setU] = useState(0.7);
  const [hire, setH] = useState(20);
  const s = useCalc((x) => scale(x, { people, ratio, util, hire }), [people, ratio, util, hire]);
  const parts: [string, number, string][] = [["שירותים שנצרכו", s.cost.used, "#1A385B"], ["ליווי", s.cost.companion, "#2C8C7E"], ["תשתית קהילתית", s.cost.community, "#8CCFC3"], ["ניהול", s.cost.overhead, "#CFCBC0"]];
  const tot = parts.reduce((a, x) => a + x[1], 0);
  const big = s.cats.slice().sort((a, b) => b.need - a.need)[0]!;
  return (
    <div className="page">
      <div><h1>מתי מרחיבים, ומה צריך</h1><p className="mut">מחושב מהפעולות בשכונות הפעילות. לא מודל נפרד.</p></div>
      <Go />
      <div className="two">
        <section className="card pad col" style={{ gap: 18 }}>
          <div className="chips" role="group" aria-label="היקף">{([[16000, "עיר גדולה"], [80000, "מחוז"], [410000, "כל זכאי הסיעוד"]] as const).map(([n, t]) => <button type="button" className="chip" key={n} aria-pressed={people === n} onClick={() => { setP(n); setH(n > 2e5 ? 200 : n > 5e4 ? 60 : 20); }}>{t}</button>)}</div>
          <Range label="משתתפים" v={people} set={setP} min={1000} max={410000} step={1000} show={num(people)} />
          <Range label="אנשים למלווה" v={ratio} set={setR} min={50} max={100} step={5} show={String(ratio)} note={ratio > 80 ? "מעל 80 הפניות באיחור עולות. כך נראית היום בית וגן." : undefined} />
          <Range label="ניצול הסל" v={util} set={setU} min={0.35} max={0.95} step={0.05} show={pct(util)} note={`נמדד עכשיו: ${pct(s.util)}`} />
          <Range label="גיוס מלוות בחודש" v={hire} set={setH} min={5} max={300} step={5} show={String(hire)} />
        </section>
        <div className="col" style={{ gap: 18 }}>
          <p className="lead" style={{ fontSize: 23 }}>{s.months > 12 ? `צוואר הבקבוק הוא גיוס: ${num(s.comps)} מלוות, ${s.months} חודשים בקצב הזה.` : `${num(s.comps)} מלוות אפשר לגייס ב-${s.months} חודשים. האתגר הוא לפתוח ${num(s.groups)} קבוצות.`}</p>
          <section className="card pad col">
            <div className="row sp wrap"><h2>עלות חודשית</h2><b className="num" style={{ fontSize: 22 }}>{mil(tot)}</b></div>
            <div className="stack" role="img" aria-label={parts.map((x) => `${x[0]} ${mil(x[1])}`).join(", ")}>{parts.map((x) => <i key={x[0]} style={{ width: `${(x[1] / tot) * 100}%`, background: x[2] }} />)}</div>
            <ul className="col" style={{ gap: 6 }}>{parts.map((x) => <li key={x[0]} className="row"><i style={{ width: 12, height: 12, borderRadius: 3, background: x[2] }} /><span className="grow">{x[0]}</span><span className="num">{mil(x[1])}</span></li>)}</ul>
            <p className="sm mut">משלמים רק על שירות שניתן. בניצול מלא: {mil(s.cost.total)}, לפי {COST.total} ₪ לאדם בחודש, מתוכם {WALLET} בסל.</p>
          </section>
          <section className="card pad">
            <h2>קבוצות שבועיות שצריך</h2>
            <p className="sm mut">הכי הרבה ב{CATS[big.c].name}</p>
            {s.cats.map((x) => <div className="hbar" key={x.c}><span>{CATS[x.c].short}</span><span className="bar"><i className={x === big ? "z" : ""} style={{ width: pct(x.need / big.need) }} /></span><span className="num">{num(x.need)}</span></div>)}
          </section>
        </div>
      </div>
      <p className="sm mut">מה החישוב מניח: אותו תמהיל שירותים וקשיים כמו כאן, קבוצות ב-85% תפוסה, מחיר אחיד. הוא לא יודע לחזות מחסור במדריכים או הבדלים בין ערים.</p>
    </div>
  );
}

const W_NAMES: [keyof Rules["weights"], string][] = [["prevention", "מניעת הידרדרות"], ["motivation", "מה חשוב לאדם"], ["fit", "התאמה לקשיים"], ["social", "ניסיון של אחרים"], ["proximity", "קרבה"]];
function RulesView({ w }: { w: World }) {
  const [r, setR] = useState<Rules>(w.rules);
  const [ver, setVer] = useState(w.rules.version);
  if (ver !== w.rules.version) { setVer(w.rules.version); setR(w.rules); }
  const dirty = JSON.stringify(r) !== JSON.stringify(w.rules);
  const eff = useCalc((x) => {
    if (x.agg || JSON.stringify(r) === JSON.stringify(x.rules)) return null;
    const y: World = { ...x, rules: r };
    const ps = x.people.filter((p) => p.nb === "pz");
    let ch = 0;
    const wch = JSON.stringify(r.weights) !== JSON.stringify(x.rules.weights);
    if (wch) for (const p of ps) if (ranked(x, p, true)[0]?.s.tpl !== ranked(y, p, true)[0]?.s.tpl) ch++;
    const a = byNb(x), b = byNb(y);
    const s = (z: typeof a, f: (q: (typeof a)[number]) => number) => z.reduce((t, q) => t + f(q), 0);
    return { ch, wch, n: ps.length, low: [s(a, (q) => q.low), s(b, (q) => q.low)], late: [s(a, (q) => q.late), s(b, (q) => q.late)], over: [a.filter((q) => q.load > x.rules.caseload).length, b.filter((q) => q.load > r.caseload).length] };
  }, [JSON.stringify(r)]);
  const log = w.log.filter((l) => l.kind === "decision" || (l.role === "system" && !l.pid)).slice().reverse();
  const tot = W_NAMES.reduce((a, [k]) => a + r.weights[k], 0);
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>כללים ובקרה</h1><p className="mut">גרסה {w.rules.version}. כל המלצה בתיק נושאת את מספר הגרסה שלה.</p></div></div>
      <div className="two">
        <section className="card pad col" style={{ gap: 18 }}>
          <h2>ספים</h2>
          <Range label="דגל אדום: ניצול נמוך" v={r.redFlag} set={(n) => setR({ ...r, redFlag: n })} min={0.2} max={0.5} step={0.05} show={pct(r.redFlag)} />
          <Range label="תקן אנשים למלווה" v={r.caseload} set={(n) => setR({ ...r, caseload: n })} min={60} max={100} step={5} show={String(r.caseload)} />
          <Range label="ימי עבודה לטיפול בפנייה" v={r.sla} set={(n) => setR({ ...r, sla: n })} min={1} max={5} step={1} show={String(r.sla)} />
          <h2>מה משפיע על הדירוג</h2>
          {W_NAMES.map(([k, n]) => <Range key={k} label={n} v={r.weights[k]} set={(x) => setR({ ...r, weights: { ...r.weights, [k]: x } })} min={0} max={50} step={5} show={pct(r.weights[k] / Math.max(1, tot))} />)}
          <label className="row sp"><span>לדרג לפי התמדה של אנשים עם אותו קושי</span><button type="button" role="switch" className="sw" aria-label="לדרג לפי התמדה של אנשים עם אותו קושי" aria-checked={r.learn} onClick={() => setR({ ...r, learn: !r.learn })} /></label>
          {dirty && !eff && <div className="ask" style={{ background: "var(--tint)" }}><p>השמירה יוצרת גרסה חדשה, ואפשר לחזור ממנה.</p><div className="row wrap"><Btn v="main" onClick={() => act({ t: "rules", rules: r, label: `עודכנו הכללים, גרסה ${w.rules.version + 1}: ${diffText(w.rules, r)}` })}>לשמור כגרסה {w.rules.version + 1}</Btn><Btn onClick={() => setR(w.rules)}>לבטל</Btn></div></div>}
          {dirty && eff && (
            <div className="ask" style={{ background: "var(--tint)" }} role="status">
              <h3>מה ישתנה אם שומרים</h3>
              <ul className="facts">
                {eff.wch && <li><Icon n="Shuffle" /><span>{eff.ch ? `ל-${cell(eff.ch)} מתוך ${eff.n} אנשים בפסגת זאב תשתנה ההמלצה הראשונה` : "ההמלצה הראשונה לא משתנה לאף אחד בפסגת זאב"}</span></li>}
                {eff.low[0] !== eff.low[1] && <li><Icon n="Flag" /><span>דגל אדום: מ-{cell(eff.low[0]!)} ל-{cell(eff.low[1]!)} אנשים</span></li>}
                {eff.late[0] !== eff.late[1] && <li><Icon n="Clock" /><span>פניות באיחור: מ-{cell(eff.late[0]!)} ל-{cell(eff.late[1]!)}</span></li>}
                {eff.over[0] !== eff.over[1] && <li><Icon n="Users" /><span>שכונות מעל התקן: מ-{eff.over[0]} ל-{eff.over[1]}</span></li>}
                {!eff.wch && eff.low[0] === eff.low[1] && eff.late[0] === eff.late[1] && eff.over[0] === eff.over[1] && <li><Icon n="Info" /><span>{r.learn !== w.rules.learn ? "הדירוג ישתנה לאנשים עם קושי ידוע, כשיש לפחות 10 אנשים להשוואה" : "אין השפעה על המצב הנוכחי"}</span></li>}
              </ul>
              <div className="row wrap"><Btn v="main" onClick={() => act({ t: "rules", rules: r, label: `עודכנו הכללים, גרסה ${w.rules.version + 1}: ${diffText(w.rules, r)}` })}>לשמור כגרסה {w.rules.version + 1}</Btn><Btn onClick={() => setR(w.rules)}>לבטל</Btn></div>
            </div>
          )}
        </section>
        <div className="col" style={{ gap: 18 }}>
          <PolicyView w={w} />
          <section className="card pad col">
            <h2>יומן החלטות</h2>
            {log.length ? <ol className="tl">{log.slice(0, 12).map((l, i) => <li key={i}><time>{rel(l.day, w.day)}</time><span>{l.text} <span className="sm mut">{l.who}</span></span></li>)}</ol> : <p className="mut">עוד לא התקבלו החלטות. כל אישור, דחייה או שינוי כלל יירשם כאן.</p>}
          </section>
          <section className="card pad col">
            <h2>מי רואה מה</h2>
            <div className="xs"><table className="tb"><thead><tr><th>מידע</th><th>אזרח</th><th>מלווה</th><th>מפעיל</th><th>מטה</th></tr></thead><tbody>
              {([["שם ופרטים", "שלו", "אנשיה", "שם פרטי בלבד", "לא"], ["מטרות וקשיים", "שלו", "אנשיה", "לא", "מצטבר"], ["הנחיה להימנע מפעילות", "שלו", "אנשיה", "לא", "לא"], ["נוכחות", "שלו", "אנשיה", "בקבוצה שלו", "מצטבר"], ["מי צפה בתיק", "כן", "לא", "לא", "לא"], ["שינוי כללים", "לא", "לא", "לא", "כן, נרשם"]] as string[][]).map((x) => <tr key={x[0]}>{x.map((c, i) => i ? <td key={i} className={c === "לא" ? "mut" : ""}>{c}</td> : <th scope="row" key={i} style={{ color: "var(--ink)" }}>{c}</th>)}</tr>)}
            </tbody></table></div>
          </section>
        </div>
      </div>
    </div>
  );
}
function diffText(a: Rules, b: Rules) {
  const o: string[] = [];
  if (a.redFlag !== b.redFlag) o.push(`דגל אדום ${pct(a.redFlag)} ל-${pct(b.redFlag)}`);
  if (a.caseload !== b.caseload) o.push(`תקן ${a.caseload} ל-${b.caseload}`);
  if (a.sla !== b.sla) o.push(`ימי טיפול ${a.sla} ל-${b.sla}`);
  for (const [k, n] of W_NAMES) if (a.weights[k] !== b.weights[k]) o.push(`${n} ${a.weights[k]} ל-${b.weights[k]}`);
  if (a.learn !== b.learn) o.push(b.learn ? "דירוג לפי קושי הופעל" : "דירוג לפי קושי כובה");
  return o.join(", ");
}
