// המסלול המודרך: שלושה מבטים חיים על אותו עולם. נוגעים באחד, והשניים האחרים משתנים.
import { useEffect, useMemo, useRef, useState } from "react";
import evidence from "virtual:evidence";
import { active, open, person, svcOf, tpl, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, CATS, GOALS, WALLET } from "@sal-ishi/engine/data";
import { ready } from "@sal-ishi/engine/fit";
import { needs, works } from "@sal-ishi/engine/metrics";
import { HAIM, RONIT, slipOf, waiting } from "@sal-ishi/practice/story";
import { ideas, journey, more, summary, type Idea } from "@sal-ishi/practice/booth";
import { results as overall } from "@sal-ishi/practice/today";
import { today } from "@sal-ishi/engine/triage";
import type { BarrierId, GoalId, Person, World } from "@sal-ishi/engine/types";
import { DOW, num, pct } from "@sal-ishi/engine/util";
import { act, reset, useCalc, useWorld } from "./store";
import { Btn, Icon, IMG, Mark, Meter, Tag } from "../../sal/src/ui/kit";
import { H, heroOf, imgOf } from "./images";
import { Shop } from "./Shop";
import "./show.css";

type Phase = "hello" | "pick" | "shop" | "week" | "slip" | "ronit" | "back" | "state" | "wide" | "land" | "end";
const ACTIVE: Record<Phase, 0 | 1 | 2> = { hello: 0, pick: 0, shop: 0, week: 0, slip: 0, ronit: 1, back: 0, state: 2, wide: 2, land: 2, end: 2 };
const PICKS: [GoalId, string][] = [["people", H.chess], ["move", H.walk], ["family", H.family], ["create", IMG.choir!], ["learn", IMG.phone!], ["give", IMG.give!]];
/** שלוש דקות ההדגמה ומעבר: כמה זמן בלי נגיעה עד שחוזרים להתחלה */
const IDLE = { choose: 120000, rest: 600000 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion:reduce)").matches ? 60 : ms));

export function Show() {
  const w = useWorld();
  const [ph, setPh] = useState<Phase>("hello");
  const [picked, setPicked] = useState<GoalId[]>([]);
  const [why, setWhy] = useState<BarrierId | null>(null);
  const [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<{ wait: number; name: string; act: number } | null>(null);
  const alive = useRef(true);
  const h = person(w, HAIM);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  // בלי נגיעה חוזרים להתחלה: במסכי הבחירה אחרי שתי דקות, כדי שהמבקר הבא יתחיל נקי, ובמצגת אחרי עשר
  const choosing = ph === "pick" || ph === "shop";
  useEffect(() => {
    if (ph === "hello") return;
    let t = 0;
    const arm = () => { clearTimeout(t); t = window.setTimeout(restart, choosing ? IDLE.choose : IDLE.rest); };
    arm();
    const evs = ["pointerdown", "keydown", "wheel", "touchmove"];
    evs.forEach((e) => addEventListener(e, arm, { passive: true }));
    return () => { clearTimeout(t); evs.forEach((e) => removeEventListener(e, arm)); };
  }, [ph]);
  function restart() {
    reset();
    setPicked([]); setWhy(null); setBefore(null); setBusy(false); setPh("hello");
  }
  const start = () => { reset(); act({ t: "guide", k: "start" }); setPicked([]); setWhy(null); setPh("pick"); };
  const toggle = (g: GoalId) => setPicked((x) => (x.includes(g) ? x.filter((y) => y !== g) : x.length < 3 ? [...x, g] : x));
  const shop = () => { act({ t: "goals", pid: HAIM, goals: picked, barriers: ["digital"], role: "citizen" }); setPh("shop"); };
  const slip = async () => {
    setBusy(true);
    for (let i = 0; more(w, i); i++) { act({ t: "tick", days: 7 }); await wait(500); if (!alive.current) return; }
    act({ t: "guide", k: "slip" });
    setBusy(false); setPh("slip");
  };
  const tell = async (b: BarrierId) => {
    setWhy(b);
    act({ t: "goals", pid: HAIM, goals: h.goals, barriers: ["digital", b], role: "citizen", call: true });
    await wait(900);
    if (alive.current) setPh("ronit");
  };
  const choose = async (i: Idea) => {
    setBusy(true);
    act({ t: "talk", pid: HAIM, note: "", barriers: why ? [why] : [], fixes: i.fixes, consent: "voice" });
    setPh("back");
    await wait(1100);
    if (!alive.current) return;
    act({ t: "tick", days: 7 });
    setBusy(false);
  };
  const need = useCalc((x) => { const ns = needs(x).filter((n) => n.key.startsWith("open|")); return ns.find((n) => n.key.startsWith("open|pz")) ?? ns[0]; });
  const decide = async () => {
    if (!need) return;
    const [, nb, t] = need.key.split("|") as [string, string, string];
    setBefore({ wait: waiting(w, nb, t) + (w.asked[`${nb}|${t}`] ?? 0), name: need.title, act: lit(w) });
    act({ t: "decide", key: need.key, choice: "yes" });
    setPh("wide"); setBusy(true);
    for (let i = 0; i < 4; i++) { await wait(700); if (!alive.current) return; act({ t: "tick", days: 7 }); }
    setBusy(false);
  };
  const land = () => setPh("land");
  const finish = () => { act({ t: "guide", k: "end" }); setPh("end"); };

  if (ph === "hello") return <Hello start={start} />;
  if (ph === "end") return <End w={w} restart={restart} />;
  const on = ACTIVE[ph];
  const say: Record<string, string> = {
    pick: "אתם חיים. מה חשוב לכם? בחרו שלושה", shop: `${WALLET} נקודות. מה תבחרו?`, week: "זה השבוע שחיים בחר. עכשיו נראה אם הוא מחזיק",
    slip: "אחרי שבועיים משהו נעצר. מה קרה לחיים?", ronit: "עכשיו אתם רונית. מה תציעו לחיים?", back: busy ? "חיים אישר. עוד שבוע עובר" : "חיים חזר",
    state: "עכשיו אתם הרשות. חיים הוא אחד מאלף", wide: busy ? "ארבעה שבועות קדימה" : "החלטה אחת, והתור התקצר", land: "עכשיו אתם המדינה. מה עובד, ומתי מרחיבים?",
  };
  const step = { pick: 0, shop: 0, week: 0, slip: 0, ronit: 1, back: 1, state: 2, wide: 2, land: 3 }[ph as Exclude<Phase, "hello" | "end">];
  return (
    <main className="show" data-on={on} data-ph={ph}>
      <header>
        <h1 aria-live="polite">{say[ph]}</h1>
        <ol className="pg" aria-label="שלבים">{["האדם", "המלווה", "הרשות", "המדינה"].map((t, i) => <li key={t} className={i <= step ? "z" : ""} aria-current={i === step ? "step" : undefined}><b className="num">{i + 1}</b>{t}</li>)}</ol>
        <button type="button" onClick={restart}><Icon n="RotateCcw" s={18} />מהתחלה</button>
      </header>
      {ph === "shop" ? <Shop w={w} goals={picked} done={() => setPh("week")} /> : <div className="tri">
        <section className={`pn hm${on === 0 ? " on" : ""}`} aria-label="חיים">
          <Haim w={w} h={h} ph={ph} picked={picked} toggle={toggle} shop={shop} slip={slip} tell={tell} why={why} busy={busy} next={() => setPh("state")} />
        </section>
        <section className={`pn rn${on === 1 ? " on" : ""}`} aria-label="רונית, המלווה"><Ronit w={w} h={h} ph={ph} why={why} choose={choose} /></section>
        <section className={`pn st${on === 2 ? " on" : ""}`} aria-label={ph === "land" ? "המדינה" : "הרשות"}><StatePane w={w} ph={ph} why={why} need={need} decide={decide} before={before} busy={busy} land={land} finish={finish} /></section>
      </div>}
    </main>
  );
}

function Hello({ start }: { start: () => void }) {
  return (
    <main className="hello">
      <div className="bl"><Mark s={38} /><b>הסל האישי</b><span>מגמלה לצמיחה</span></div>
      <img src={H.alone} alt="חיים יושב לבד בסלון" />
      <div className="tx">
        <p className="who">חיים, 78. גר לבד בפסגת זאב.</p>
        <h1>היום כולם מקבלים אותו מענה.<br />מה אם השבוע נבנה סביבו?</h1>
        <button type="button" className="btn big" onClick={start}>לבנות לחיים שבוע</button>
      </div>
      <small>המערכת עובדת. חיים והנתונים בדויים.</small>
    </main>
  );
}

function Haim({ w, h, ph, picked, toggle, shop, slip, tell, why, busy, next }: { w: World; h: Person; ph: Phase; picked: GoalId[]; toggle: (g: GoalId) => void; shop: () => void; slip: () => void; tell: (b: BarrierId) => void; why: BarrierId | null; busy: boolean; next: () => void }) {
  const xs = active(h);
  const bad = ph === "slip" || ph === "ronit" ? slipOf(w, h) : undefined;
  const wa = wallet(w, h);
  const sum = summary(w);
  const home = xs.map((e) => tpl(svcOf(w, e.svc))).filter((t) => t.kind === "product");
  const lastOf = [...xs].reverse().find((e) => tpl(svcOf(w, e.svc)).kind !== "product");
  const last = lastOf ? tpl(svcOf(w, lastOf.svc)) : null;
  const hero = ph === "pick" || !last ? H.alone : bad ? H.alone : ph === "back" ? heroOf(tpl(svcOf(w, (xs.find((e) => e.buddy) ?? lastOf!).svc))) : heroOf(last);
  return (
    <>
      <figure className="hero"><img key={hero} src={hero} alt="" /><figcaption><b>חיים</b><span>הטלפון שלו</span></figcaption></figure>
      <div className="in" tabIndex={0}>
        {ph === "pick" ? (
          <>
            <div className="gl" role="group" aria-label="מה חשוב לחיים">
              {PICKS.map(([g, im]) => { const i = picked.indexOf(g); return (
                <button type="button" key={g} aria-pressed={i >= 0} disabled={i < 0 && picked.length === 3} onClick={() => toggle(g)}><img src={im} alt="" /><span>{GOALS[g].self}</span>{i >= 0 && <em>{i + 1}</em>}</button>); })}
            </div>
            <Btn v="main" big wide disabled={picked.length < 3} onClick={shop}>{picked.length < 3 ? `עוד ${3 - picked.length}` : "לבחור מהסל"}</Btn>
          </>
        ) : (
          <>
            {ph === "week" && <p className="sum">חיים בחר {sum.n}, {sum.cats === 1 ? "מתחום אחד" : `מ-${sum.cats} תחומים`}, ונשארו {sum.left} נקודות.</p>}
            <Week w={w} h={h} bad={bad?.id} tight={ph === "slip"} />
            {ph !== "slip" && home.length > 0 && <p className="athome"><Icon n="House" s={18} />ועוד בסל: {home.map((t) => t.short).join(", ")}</p>}
            {ph !== "slip" && <div className="pt"><Meter {...wa} used={0} held={sum.used} total={WALLET} /><span className="num">{sum.used} מתוך {WALLET} נקודות בחודש</span></div>}
            {ph === "week" && <Btn v="main" big wide disabled={busy} onClick={slip}>{busy ? "הזמן עובר" : "לקפוץ שבועיים קדימה"}</Btn>}
            {ph === "slip" && bad && (
              <div className="talk">
                <p><b>{why ? `"${BARRIERS[why].self}"` : `לא ראינו אותך ב${tpl(svcOf(w, bad.svc)).short}. מה קרה?`}</b></p>
                {!why ? <div className="rs">{(["fall", "alone", "mood", "hours"] as BarrierId[]).map((b) => <button type="button" key={b} onClick={() => tell(b)}>{BARRIERS[b].self}</button>)}</div> : <p>נשלח לרונית.</p>}
              </div>
            )}
            {ph === "ronit" && why && <div className="talk"><p>"{BARRIERS[why].self}"</p><p className="mut">רונית מתקשרת עכשיו</p></div>}
            {ph === "back" && !busy && <Btn v="main" big wide onClick={next}>ומה הרשות רואה?</Btn>}
          </>
        )}
      </div>
    </>
  );
}
function Week({ w, h, bad, tight }: { w: World; h: Person; bad?: string; tight?: boolean }) {
  const xs = active(h).map((e) => ({ e, s: svcOf(w, e.svc) }));
  return (
    <ol className={`wkg${tight ? " tight" : ""}`} aria-label="השבוע של חיים">
      {[0, 1, 2, 3, 4].map((d) => { const y = xs.filter((x) => x.s.days.includes(d)).sort((a, b) => a.s.hour.localeCompare(b.s.hour)); return (
        <li key={d}><b>{DOW[d]}</b>
          {y.length ? y.map(({ e, s }) => { const t = tpl(s); const came = e.att.filter((a) => a[1] === "came").length; return (
            <div key={e.id} className={`ac${bad === e.id ? " off" : ""}`} style={{ borderColor: bad === e.id ? undefined : CATS[t.cat].c, animationDelay: `${d * 0.18}s` }}>
              <img src={imgOf(t)} alt="" /><span>{t.short}</span><small className="num">{bad === e.id ? "לא הגיע" : came && w.day > e.start ? <><Icon n="Check" s={13} />{s.hour}</> : s.hour}</small>
            </div>); }) : <div className="no">לבד בבית</div>}
        </li>); })}
    </ol>
  );
}

function Ronit({ w, h, ph, why, choose }: { w: World; h: Person; ph: Phase; why: BarrierId | null; choose: (i: Idea) => void }) {
  const n = w.people.filter((p) => p.comp === RONIT).length;
  const q = useCalc((x) => today(x, RONIT));
  const xs = useMemo(() => (ph === "ronit" && why ? ideas(w, h, why) : []), [ph, why, w.day]);
  const log = w.log.filter((l) => l.pid === HAIM && l.kind !== "view" && (ph !== "back" || l.kind === "act")).slice(ph === "back" ? -3 : -5).reverse();
  const e = slipOf(w, h);
  const good = active(h).filter((x) => x.id !== e?.id && x.att.some((a) => a[1] === "came"))[0];
  return (
    <>
      <figure className="hero sm"><img src={H.ronit} alt="" /><figcaption><b>רונית</b><span>מלווה {n} אנשים</span></figcaption></figure>
      <div className="in" tabIndex={0}>
        {ph === "ronit" && why ? (
          <>
            <div className="al"><b>חיים ביקש שיחה</b><p>"{BARRIERS[why].self}"</p>{good && <p className="mut">ל{tpl(svcOf(w, good.svc)).short} הוא ממשיך להגיע. זה לא חוסר רצון.</p>}</div>
            <div className="col" style={{ gap: 9 }}>
              {xs.map((i, k) => <button type="button" key={i.id} className={`idea${k === 0 && i.proof ? " z" : ""}`} onClick={() => choose(i)}><b>{i.title}</b><span>{i.sub}</span>{i.proof && <em>{i.proof}</em>}</button>)}
            </div>
          </>
        ) : ph === "slip" ? (
          <div className="al"><b>התראה: חיים</b><p>{e ? `שני מפגשים בלי הגעה ל${tpl(svcOf(w, e.svc)).short}` : ""}</p><p className="mut">הגיעה לרונית לבד, בלי שמישהו דיווח.</p></div>
        ) : ph === "state" || ph === "wide" || ph === "land" ? (
          <p className="ct">חיים ממשיך להגיע. רונית פנויה למי שצריך אותה עכשיו.</p>
        ) : (
          <p className="ct"><b className="num">{q.first.length}</b> שיחות להיום, לפי דחיפות.{q.rest.length ? ` עוד ${q.rest.length} בתור.` : ""}</p>
        )}
        {ph === "back" && evidence && <div className="ev"><b>{evidence.companion.big}</b><span>{evidence.companion.text}<small>{evidence.companion.note}</small></span></div>}
        {ph !== "ronit" && (
          <ol className="fd" aria-label="מה השתנה אצל חיים">{log.map((l, i) => <li key={`${log.length}-${l.day}-${l.text}`} className={i === 0 ? "nw" : ""}><Icon n={l.role === "citizen" ? "User" : l.role === "companion" ? "HeartHandshake" : l.text.includes("לא") || l.text.includes("בלי") ? "CircleAlert" : "Check"} s={17} /><span>{l.text}</span></li>)}</ol>
        )}
      </div>
    </>
  );
}

const isLit = (w: World, p: Person) => p.enr.some((e) => { for (let i = e.att.length - 1; i >= 0 && e.att[i]![0] >= w.day - 7; i--) if (e.att[i]![1] === "came") return true; return false; });
const lit = (w: World) => w.people.filter((p) => isLit(w, p)).length;
function StatePane({ w, ph, why, need, decide, before, busy, land, finish }: { w: World; ph: Phase; why: BarrierId | null; need?: ReturnType<typeof needs>[number]; decide: () => void; before: { wait: number; name: string; act: number } | null; busy: boolean; land: () => void; finish: () => void }) {
  const d = useCalc((x) => x.nbs.map((n) => ({ n, ps: x.people.filter((p) => p.nb === n.id).map((p) => ({ id: p.id, l: isLit(x, p), b: open(p) })) })));
  const all = d.flatMap((x) => x.ps);
  const same = why ? all.filter((p) => p.b.includes(why)).length : 0;
  const mark = (ph === "state" || ph === "wide") && why;
  const last = w.decisions.at(-1);
  const now = last?.nb ? waiting(w, last.nb, last.tpl!) + (w.asked[`${last.nb}|${last.tpl}`] ?? 0) : 0;
  if (ph === "land") return <Land why={why} finish={finish} />;
  return (
    <div className="in" tabIndex={0}>
      <div className="sh"><b>הרשות</b><span>אותם נתונים, בלי שמות</span></div>
      {ph === "state" && why && need && (
        <div className="al">
          <p><b>{num(same)} אנשים עם אותו קושי כמו חיים.</b></p>
          <p>{need.title}. {need.why}</p>
          <Btn v="main" big wide onClick={decide}>{need.yes}</Btn>
          <p className="mut sm">{need.cost}</p>
        </div>
      )}
      {ph === "wide" && before && (
        <div className="al ok">
          <p>{before.name}</p>
          <p className="big num">{before.wait} <Icon n="ArrowLeft" s={26} /> {now}</p>
          <p className="mut">{busy ? "הקבוצה נפתחת אחרי שבועיים, והממתינים נכנסים לפי התור" : `${Math.max(0, before.wait - now)} אנשים כבר לא מחכים`}</p>
          {!busy && <Btn v="main" big wide onClick={land}>ומה המדינה רואה?</Btn>}
        </div>
      )}
      <div className="dots2" role="img" aria-label={`${lit(w)} מתוך ${all.length} אנשים הגיעו לפעילות השבוע`}>
        {d.filter((x) => x.ps.length).map(({ n, ps }) => { const C = 50; const R = Math.ceil(ps.length / C); return (
          <div key={n.id}><span>{n.name}</span>
            <svg viewBox={`0 0 ${C * 10} ${R * 10}`}>{ps.map((p, i) => { const x = C * 10 - 5 - (i % C) * 10; const y = 5 + Math.floor(i / C) * 10; const me = p.id === HAIM; return <circle key={p.id} cx={x} cy={y} r={me ? 5 : mark && p.b.includes(why!) ? 4.4 : 3.3} className={`${p.l ? "l" : "f"}${mark && p.b.includes(why!) ? " m" : ""}${me ? " me" : ""}`} />; })}</svg>
          </div>); })}
      </div>
      <p className="lg"><i className="l" />הגיעו השבוע <b className="num">{num(lit(w))}</b><i className="f" />לא הגיעו <b className="num">{num(all.length - lit(w))}</b><i className="me" />חיים</p>
      {ph !== "state" && ph !== "wide" && <p className="mut">כל נקודה היא אדם. היא נדלקת כשהוא מגיע לפעילות.</p>}
    </div>
  );
}

/** המדינה: מה מחזיק אנשים עם אותו קושי, ואילו תנאים צריך לעמוד בהם לפני שמרחיבים */
function Land({ why, finish }: { why: BarrierId | null; finish: () => void }) {
  const xs = useCalc((x) => works(x, why).filter((v) => v.n >= 15), [why]);
  const rs = useCalc((x) => ready(x));
  // אותו תחום בלבד, כדי להשוות שירותים שמחליפים זה את זה
  let hi = undefined as (typeof xs)[number] | undefined, lo = hi, top = 0;
  for (const a of xs) for (const c of xs) if (a.t.cat === c.t.cat && a.t.goals[0] === c.t.goals[0] && a.rate - c.rate > top) [hi, lo, top] = [a, c, a.rate - c.rate];
  const go_ = rs.filter((r) => r.go).length;
  const block = rs[0]?.cs.map((c, i) => ({ c, n: rs.filter((r) => r.cs[i]!.ok === false).length })).filter((x) => x.n).sort((a, b) => b.n - a.n) ?? [];
  return (
    <div className="in" tabIndex={0}>
      <div className="sh"><b>המדינה</b><span>מצטבר בלבד, בלי שמות ובלי תיקים</span></div>
      {hi && lo && hi !== lo && (
        <section className="al">
          <p><b>מה מחזיק אנשים עם אותו קושי כמו חיים?</b></p>
          {[hi, lo].map((x, i) => <div className="vs" key={x.t.key}><span>{x.t.short}</span><span className="bar"><i className={i ? "" : "z"} style={{ width: pct(x.rate) }} /></span><b className="num">{pct(x.rate)}</b></div>)}
          <p className="mut sm">כמה עוד הגיעו אחרי שמונה שבועות, מתוך {hi.n} ו-{lo.n}</p>
        </section>
      )}
      <section className="rd">
        <h2>{go_ ? `${go_} מתוך ${rs.length} שכונות מוכנות להרחבה` : "עוד לא מרחיבים, ורואים בדיוק למה"}</h2>
        <ul>{rs.map((r) => <li key={r.nb}><b>{r.name}</b><span className="gd">{r.cs.map((c) => <i key={c.k} className={c.ok === null ? "u" : c.ok ? "y" : "n"} title={`${c.name}: ${c.now}`} />)}</span><span className="sm">{r.go ? "עומדת בתנאים" : r.cs.filter((c) => c.ok === false).map((c) => c.name).join(", ")}</span></li>)}</ul>
        {block[0] && <p className="sm mut">מה חוסם הכי הרבה: {block[0].c.name}, ב-{block[0].n} שכונות. הקו: {block[0].c.need}.</p>}
      </section>
      <Btn v="main" big wide onClick={finish}>לסיכום</Btn>
    </div>
  );
}

/** הסיכום: מה השתנה אצל חיים, ומה השתנה אצל כולם לעומת לפני התוכנית */
/** החזון שבסוף המסלול. רק התחום הראשון בנוי ומודגם, והשאר מסומנים כשלב לבחינה. */
const LIVES = [
  { area: "זקנה", from: "מסיעוד", to: "לחיים פעילים", here: true },
  { area: "עבודה", from: "מאבטלה", to: "לתעסוקה", here: false },
  { area: "נכות ומוגבלות", from: "מנכות ומוגבלות", to: "לעצמאות ושיקום", here: false },
];
const METHOD = ["האדם במרכז", "תקציב אישי ובחירה", "ליווי", "תשלום על מה שבוצע", "מדידה מול יעד"];

function Vision() {
  return (
    <section className="vis" aria-labelledby="vis-h">
      <div>
        <div className="hd"><p>שירות ציבורי 2.0: מגמלה לצמיחה</p><h2 id="vis-h">מערכת הפעלה משופרת לאזרח בישראל</h2><span>לא רק גמלה, אלא דרך: שירות שמותאם לאתגר החיים של האדם ונמדד בתוצאה.</span></div>
        <ul>{LIVES.map((x) => (
          <li key={x.area} className={x.here ? "here" : ""}>
            <div className="row sp wrap"><b>{x.area}</b><em>{x.here ? "מודגם כאן" : "השלב הבא לבחינה"}</em></div>
            <p><span>{x.from}</span> <strong>{x.to}</strong></p>
          </li>
        ))}</ul>
        <p className="way"><b>אותה שיטה:</b>{METHOD.map((m) => <span key={m}>{m}</span>)}</p>
      </div>
    </section>
  );
}

function End({ w, restart }: { w: World; restart: () => void }) {
  const h = person(w, HAIM);
  const xs = active(h);
  const all = useMemo(() => overall(), []);
  const row = (k: string) => all.rows.find((r) => r.key === k);
  const self = row("self");
  const results = ([["out", "יוצאים יותר מהבית"], ["people", "נפגשים עם יותר אנשים"], ["move", "עושים יותר פעילות גופנית"], ["choice", "מחליטים יותר בעצמם"]] as const).flatMap(([k, text]) => { const v = row(k)?.up; return v == null ? [] : [{ big: pct(v), text }]; });
  return (
    <main className="fin">
      <header>
        <img src={H.walk} alt="" />
        <div><div className="bl"><Mark s={38} /><b>הסל האישי</b><span>מגמלה לצמיחה</span></div>
          <h1>משירות אחיד ל-410 אלף זכאי סיעוד, לשבוע שנבנה סביב אדם אחד.</h1>
          <div className="row wrap"><button type="button" className="btn big gh" onClick={restart}><Icon n="RotateCcw" s={20} />להתחיל מחדש</button></div></div>
      </header>
      <div className="cards">
        <section className="card pad col jr">
          <div className="row sp wrap"><h2><i className="num">1</i>אצל חיים: לפני ואחרי</h2><Tag tone="amber">הדגמה, נתונים בדויים</Tag></div>
          <ul>{journey(w).map((r) => <li key={r.name}><b>{r.name}</b><span className="was">{r.before}</span><Icon n="ArrowLeft" s={18} /><strong>{r.now}</strong></li>)}</ul>
          <p className="mut">מה שחשוב לו: {h.goals.map((g) => GOALS[g].about).join(", ")}. מה שבחר: {xs.map((e) => tpl(svcOf(w, e.svc)).short).join(", ")}.</p>
        </section>
        {evidence && (
          <section className="card pad col evs">
            <div className="row sp wrap"><h2><i className="num">2</i>מה כבר נמדד בירושלים</h2><Tag tone="green">פיילוט, אנשים אמיתיים</Tag></div>
            {evidence.lead && <p>{evidence.lead}</p>}
            <ul>{evidence.items.map((x) => <li key={x.big}><b className="num">{x.from && <s>{x.from}<Icon n="ArrowLeft" s={22} /></s>}{x.big}</b><span>{x.text}</span></li>)}</ul>
            <small className="mut">{evidence.source}</small>
          </section>
        )}
        {self?.held != null && (
          <section className="card pad col res">
            <div className="row sp wrap"><h2><i className="num">{evidence ? 3 : 2}</i>אצל כולם: לעומת לפני התוכנית</h2><Tag tone="amber">הדגמה, נתונים בדויים</Tag></div>
            <p className="hl"><b className="num">{pct(self.held)}</b><span>שמרו על התפקוד העצמאי או השתפרו<small>{pct(self.down!)} ירדו</small></span></p>
            <ul>{results.map((x) => <li key={x.text}><b className="num">{x.big}</b><span>{x.text}</span></li>)}</ul>
            <small className="mut">{num(all.n)} אנשים שנמדדו פעמיים: בכניסה ואחרי כמה חודשים. בלי קבוצת השוואה עוד אי אפשר לייחס את זה לסל.</small>
          </section>
        )}
      </div>
      <Vision />
    </main>
  );
}
