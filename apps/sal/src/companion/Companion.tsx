import { useMemo, useState } from "react";
import { came, capOf, check, compNow, full, hits, lastCame, nextOf, open, perMonth, person, runs, say, svcOf, tpl, trailing, util30, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, CATS, CAT_IDS, GOALS } from "@sal-ishi/engine/data";
import { ranked } from "@sal-ishi/engine/match";
import { when } from "@sal-ishi/engine/world";
import { myComp } from "../me";
import { flag, REASON, today, type Item } from "@sal-ishi/engine/triage";
import { fileStats, focus, type Focus, type FocusRow } from "@sal-ishi/engine/insight";
import type { Person, World } from "@sal-ishi/engine/types";
import { ago, dm, DOWS, pct, rel } from "@sal-ishi/engine/util";
import { act, useCalc, useWorld } from "../store";
import { go } from "../nav";
import { Avatar, Btn, CatTag, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Shell } from "../ui/Shell";
import { Case } from "./Case";
import { Verify } from "./Verify";
import { Suggest } from "./Track";

export function Companion({ view }: { view: string }) {
  const w = useWorld();
  const [v, id] = view.split("_") as [string, string | undefined];
  const d = useCalc((x) => today(x, myComp()));
    const me = w.comps.find((c) => c.id === myComp()) ?? { id: "", name: "מלווה", nb: "" };
  const mine = w.people.filter((p) => compNow(w, p) === myComp());
  return (
    <Shell
      base="companion" cur={v || "today"} who={{ name: me.name, role: `מלווה, ${w.nbs.find((n) => n.id === me.nb)?.name ?? ""}`, first: me.name, last: "" }}
      items={[["today", "היום", "ListChecks", d.first.length || undefined], ["people", "האנשים שלי", "Users"], ["services", "שירותים בשכונה", "Store"]]}
      foot={`${mine.length} אנשים בליווי. התקן: עד ${w.rules.caseload}.`}
    >
      {v === "people" ? <People w={w} id={id} /> : v === "services" ? <Services w={w} /> : <Today w={w} d={d} id={id} />}
    </Shell>
  );
}

const FOCUS: [keyof Focus, string, string, string][] = [
  ["today", "היום", "Clock", "אין שיחות שמחכות להיום."],
  ["slip", "לפני שנושרים", "TrendingDown", "אף אחד לא מגיע פחות מהרגיל."],
  ["ready", "מוכנים לצעד הבא", "ArrowUpRight", "אין כרגע מי שמוכן לצעד הבא."],
  ["wins", "הצלחות", "Sparkles", "עוד אין שיפור במדידה חוזרת."],
];

function Today({ w, d, id }: { w: World; d: { first: Item[]; rest: Item[] }; id?: string }) {
  const comp = myComp();
  const { first, rest } = d;
  const q = [...first, ...rest];
  const [all, setAll] = useState(false);
  const [k, setK] = useState<keyof Focus>("today");
  const f = useCalc((x) => focus(x, comp));
  const st = useCalc((x) => fileStats(x, comp));
  const done = w.people.filter((p) => compNow(w, p) === comp && p.handled === w.day);
  const tried = w.people.filter((p) => compNow(w, p) === comp && p.snooze !== undefined && p.snooze > w.day && p.handled !== w.day);
  const wide = typeof innerWidth === "number" && innerWidth > 1000;
  const rows = f[k];
  const sel = w.people.some((p) => p.id === id) ? id : wide ? rows[0]?.p.id : undefined;
  const over = (xs: Item[]) => { const n = xs.filter((i) => i.due < w.day).length; return n ? `, ${n === xs.length ? "כולן" : n === 1 ? "אחת מהן" : `${n} מהן`} באיחור` : ""; };
  const late = first.filter((i) => i.due < w.day).length;
  const next = q.find((i) => i.p.id !== sel);
  const name = w.comps.find((c) => c.id === comp)?.name ?? "";
  return (
    <div className={`com${id && sel ? " has" : ""}`}>
      <header className="com-hd">
        <h1>{first.length ? `בוקר טוב ${name}. ${first.length === 1 ? "שיחה אחת" : `${first.length} שיחות`} להיום${late ? `, ${late} באיחור` : ""}` : done.length ? "סיימת את השיחות להיום" : `בוקר טוב ${name}. אין פניות פתוחות`}</h1>
        <p className="mut sm">{q.length ? `לפי דחיפות${over(first)}. ${rest.length ? `עוד ${rest.length} בתור אחריהן${over(rest)}.` : "אחריהן סיימת."}` : "כל מי שבאחריותך פעיל, בלי סימן לבעיה."}</p>
        <ul className="tiles">
          <li><b className="num">{st.n}</b><span>אנשים באחריותך</span><small>{st.active} פעילים החודש</small></li>
          <li><b className="num">{pct(st.util)}</b><span>ניצול הסל בתיק שלך</span><div className="ub" role="img" aria-label={`${pct(st.util)}, היעד ${pct(st.target)}`}><div className="bar"><i style={{ width: pct(Math.min(1, st.util)) }} /><u style={{ insetInlineStart: pct(st.target) }} /></div></div><small>היעד {pct(st.target)}</small></li>
          <li><b className="num">{st.better} מתוך {st.two}</b><span>השתפרו מאז הכניסה</span><small>מבין מי שנמדדו פעמיים</small></li>
          <li><b className="num">{st.ready}</b><span>מוכנים לצעד הבא</span><small>אפשר לפנות זמן ליווי</small></li>
        </ul>
        <div className="chips focus" role="group" aria-label="מיקוד">{FOCUS.map(([key, t, icon]) => <button type="button" className="chip" key={key} aria-pressed={k === key} onClick={() => { setK(key); go("companion-today"); }}><Icon n={icon} s={18} />{t} <b className="num">{f[key].length}</b></button>)}</div>
      </header>
      <div className={`split flow${id && sel ? " has" : ""}`}>
        <section className="q" aria-label={k === "today" ? "הפניות של היום" : FOCUS.find((x) => x[0] === k)![1]} tabIndex={0}>
          {k === "today" ? <>
            <ul>{first.map((i) => <Row key={i.p.id} i={i} w={w} on={sel === i.p.id} />)}</ul>
            <Verify w={w} />
            {rest.length > 0 && (
              <>
                <button type="button" className="qi" style={{ display: "flex", justifyContent: "space-between" }} aria-expanded={all} onClick={() => setAll(!all)}><b>הבאות בתור ({rest.length})</b><Icon n={all ? "ChevronUp" : "ChevronDown"} /></button>
                {all && <ul>{rest.map((i) => <Row key={i.p.id} i={i} w={w} on={sel === i.p.id} />)}</ul>}
              </>
            )}
            {(done.length > 0 || tried.length > 0) && (
              <>
                <h2 className="sec">טופלו היום ({done.length + tried.length})</h2>
                <ul>{[...done, ...tried].map((p) => <li key={p.id}><button type="button" className="qi" aria-current={sel === p.id} onClick={() => go(`companion-today_${p.id}`)}><Avatar p={p} s={36} /><span className="ti">{full(p)}</span><Icon n={p.handled === w.day ? "Check" : "PhoneMissed"} s={18} /><span className="wh">{p.handled === w.day ? "שיחה נרשמה" : `לא ענה, ניסיון ${p.tries}`}</span></button></li>)}</ul>
              </>
            )}
          </> : <ul>{rows.map((r) => <Short key={r.p.id} r={r} on={sel === r.p.id} />)}</ul>}
          {!rows.length && <p className="mut sm pad">{FOCUS.find((x) => x[0] === k)![3]}</p>}
        </section>
        <section className="case" aria-label="התיק" tabIndex={0}>
          {sel ? <Case key={sel} w={w} pid={sel} next={next} back={() => go("companion-today")} sub={wide} /> : <Empty icon="CircleCheck" title="היום פנוי">אפשר לעבור על מי שלא שוחחת איתם מזמן, במסך האנשים שלי.</Empty>}
        </section>
      </div>
    </div>
  );
}
function Short({ r, on }: { r: FocusRow; on: boolean }) {
  return (
    <li>
      <button type="button" className="qi" aria-current={on} onClick={() => go(`companion-today_${r.p.id}`)}>
        <Avatar p={r.p} />
        <span className="ti">{full(r.p)}</span>
        <span />
        <span className="wh">{r.line}</span>
      </button>
    </li>
  );
}
function Row({ i, w, on }: { i: Item; w: World; on: boolean }) {
  const d = i.due - w.day;
  return (
    <li>
      <button type="button" className="qi" aria-current={on} onClick={() => go(`companion-today_${i.p.id}`)}>
        <Avatar p={i.p} />
        <span className="ti">{full(i.p)}</span>
        <Tag tone={REASON[i.r].tone}>{REASON[i.r].name}</Tag>
        <span className="wh">{i.title}</span>
        <span className={`due${d < 0 ? " late" : ""}`}>{d < 0 ? `באיחור ${-d === 1 ? "יום" : `${-d} ימים`}` : d === 0 ? "עד היום" : d === 1 ? "עד מחר" : `עד ${dm(i.due)}`}</span>
      </button>
    </li>
  );
}

type F = "all" | "flag" | "low" | "none" | "phone";
function People({ w, id }: { w: World; id?: string }) {
  const [t, setT] = useState("");
  const [f, setF] = useState<F>("all");
  const rows = useCalc((x) => x.people.filter((p) => compNow(x, p) === myComp()).map((p) => ({ p, it: flag(x, p), u: util30(x, p), last: lastCame(p), wa: wallet(x, p), n: p.enr.filter((e) => e.status === "active").length })).sort((a, b) => a.p.first.localeCompare(b.p.first, "he")));
  if (id && w.people.some((p) => p.id === id)) return <section className="case" tabIndex={0} aria-label="התיק"><Case key={id} w={w} pid={id} back={() => go("companion-people")} /></section>;
  const xs = rows.filter((r) => (!t || full(r.p).includes(t.trim())) && (f === "all" || (f === "flag" && r.it) || (f === "low" && r.u < w.rules.redFlag && w.day - r.p.joined > 35) || (f === "none" && !r.n) || (f === "phone" && r.p.channel === "phone")));
  const fs: [F, string][] = [["all", "כולם"], ["flag", "עם פנייה פתוחה"], ["low", `מימוש מתחת ל-${pct(w.rules.redFlag)}`], ["none", "בלי שירות פעיל"], ["phone", "בלי אפליקציה"]];
  return (
    <div className="page">
      <h1>האנשים שלי</h1>
      <div className="row wrap">
        <label style={{ width: 240 }}><span className="sr">חיפוש לפי שם</span><input type="search" value={t} onChange={(e) => setT(e.target.value)} placeholder="חיפוש לפי שם" /></label>
        <div className="chips" role="group" aria-label="סינון">{fs.map(([k, n]) => <button type="button" className="chip" key={k} aria-pressed={f === k} onClick={() => setF(k)}>{n}</button>)}</div>
      </div>
      <div className="card xs">
        {xs.length ? (
          <table className="tb">
            <caption className="sr">{xs.length} אנשים</caption>
            <thead><tr><th>שם</th><th>מצב</th><th>מימוש 30 יום</th><th className="hide-m">שירותים</th><th className="hide-m">פעילות אחרונה</th><th className="hide-m">שיחה אחרונה</th></tr></thead>
            <tbody>
              {xs.map((r) => (
                <tr key={r.p.id}>
                  <td><button type="button" className="lnk" onClick={() => go(`companion-people_${r.p.id}`)}>{full(r.p)}</button><div className="sm mut">גיל {r.p.age}, רמה {r.p.level}</div></td>
                  <td>{r.it ? <Tag tone={REASON[r.it.r].tone}>{REASON[r.it.r].name}</Tag> : <span className="mut">{w.day - r.p.joined < 35 ? "בהתחלה" : r.u < w.rules.redFlag ? "בטיפול" : "תקין"}</span>}</td>
                  <td><div className="ub"><div className="bar"><i style={{ width: pct(Math.min(1, r.u)) }} /><u style={{ insetInlineStart: pct(w.rules.redFlag) }} /></div><span className="num">{pct(r.u)}</span></div></td>
                  <td className="num hide-m">{r.n}</td>
                  <td className="hide-m">{r.last > -1e8 ? ago(w.day - r.last) : "עוד לא"}</td>
                  <td className="hide-m">{ago(w.day - r.p.lastContact)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty icon="SearchX" title="לא נמצאו אנשים"><Btn onClick={() => { setT(""); setF("all"); }}>לנקות את הסינון</Btn></Empty>}
      </div>
    </div>
  );
}

function Services({ w }: { w: World }) {
  const [sel, setSel] = useState<string | null>(null);
  const [free, setFree] = useState(false);
  const [sug, setSug] = useState(false);
  const home = w.nbs.find((n) => n.id === w.comps.find((c) => c.id === myComp())?.nb);
  const xs = w.services.filter((s) => s.nb === w.comps.find((c) => c.id === myComp())?.nb && s.status !== "closed" && tpl(s).kind !== "product");
  const wait = (id: string) => w.people.reduce((a, p) => a + p.enr.filter((e) => e.svc === id && e.status === "wait").length, 0);
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>שירותים ב{home?.name ?? "שכונה"}</h1><p className="mut">מקום פנוי הוא הזדמנות. לחיצה על שירות מראה למי מהאנשים שלך הוא מתאים.</p></div>
        <div className="row wrap"><button type="button" className="chip" aria-pressed={free} onClick={() => setFree(!free)}>רק עם מקום פנוי</button><Btn icon="Lightbulb" onClick={() => setSug(true)}>להציע ספק או יוזמה</Btn></div></div>
      {sug && <Suggest w={w} nb={home?.id ?? ""} close={() => setSug(false)} />}
      {[...CAT_IDS.filter((c) => c !== "prevention_products"), "qol" as const].map((c) => {
        const ys = xs.filter((s) => tpl(s).cat === c && (!free || (s.taken < capOf(s) && runs(w, s))));
        return ys.length ? (
          <section key={c} className="col">
            <h2 style={{ color: CATS[c].c }}>{CATS[c].name}</h2>
            <div className="card xs">
              <table className="tb">
                <thead><tr><th style={{ width: "34%" }}>שירות</th><th>מתי</th><th className="hide-m">מפעיל</th><th>מקומות</th></tr></thead>
                <tbody>{ys.map((s) => { const n = capOf(s) - s.taken; const wt = wait(s.id); return (
                  <tr key={s.id}>
                    <td><button type="button" className="lnk" onClick={() => setSel(s.id)}>{tpl(s).name}</button></td>
                    <td className="num">{s.days.map((d) => DOWS[d]).join(" ")} {s.hour}</td>
                    <td className="hide-m mut">{s.provider}</td>
                    <td>{s.opened > w.day ? <Tag tone="blue">נפתח {dm(s.opened)}</Tag> : n > 0 ? <Tag tone="green">{n} פנויים</Tag> : <Tag tone="amber">מלא{wt ? `, ${wt} מחכים` : ""}</Tag>}</td>
                  </tr>); })}</tbody>
              </table>
            </div>
          </section>
        ) : null;
      })}
      {sel && <Fits w={w} id={sel} close={() => setSel(null)} />}
    </div>
  );
}
function Fits({ w, id, close }: { w: World; id: string; close: () => void }) {
  const s = svcOf(w, id);
  const t = tpl(s);
  const xs = useMemo(() => w.people.filter((p) => compNow(w, p) === myComp() && !p.dismissed[s.tpl] && !p.enr.some((e) => e.status !== "ended" && svcOf(w, e.svc).tpl === s.tpl) && !["points", "month", "clash", "move"].includes(check(w, p, s)?.code ?? "")).map((p) => ({ p, m: ranked(w, p).findIndex((m) => m.s.id === id), u: util30(w, p) })).filter((x) => x.m >= 0 && x.m < 6).sort((a, b) => a.m - b.m || a.u - b.u).slice(0, 8), [w.day, id]);
  return (
    <Sheet title={t.name} onClose={close}>
      <div className="col">
        <p>{t.desc}</p>
        <p className="mut sm">{s.hour ? when(s) : ""}. {s.place}. {s.provider}.</p>
        <h3>למי מהאנשים שלך זה מתאים</h3>
        {xs.length ? <ul>{xs.map(({ p, u }) => (
          <li key={p.id} className="row sp" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span><b>{full(p)}</b><br /><span className="sm mut">{p.goals.filter((g) => t.goals.includes(g)).map((g) => GOALS[g].about).join(", ") || "מתאים לקשיים"}. מימוש {pct(u)}</span></span>
            <Btn onClick={() => { close(); go(`companion-people_${p.id}`); }}>לתיק</Btn>
          </li>))}</ul> : <p className="mut">כרגע אין אצלך מי שזה מתאים לו יותר מהחלופות.</p>}
      </div>
    </Sheet>
  );
}
