// המסלול המודרך: שלושה מבטים חיים על אותו עולם. נוגעים באחד, והשניים האחרים משתנים.
import { useEffect, useMemo, useRef, useState } from "react";
import evidence from "virtual:evidence";
import { active, open, perMonth, person, slot, svcOf, tpl, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, CATS, GOALS, WALLET } from "@sal-ishi/engine/data";
import { helpers, options, type Option } from "@sal-ishi/engine/fixes";
import { ranked } from "@sal-ishi/engine/match";
import { ready } from "@sal-ishi/engine/fit";
import { needs, works } from "@sal-ishi/engine/metrics";
import { HAIM, RONIT, slipOf, waiting } from "@sal-ishi/engine/sim";
import { queue } from "@sal-ishi/engine/triage";
import type { BarrierId, Fix, GoalId, Person, Service, World } from "@sal-ishi/engine/types";
import { DOW, num, pct } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, reset, useCalc, useWorld } from "../store";
import { Btn, H, Icon, IMG, imgOf, Mark, Meter, Tag } from "../ui/kit";
import "./show.css";

type Phase = "hello" | "pick" | "fill" | "week" | "slip" | "ronit" | "back" | "state" | "wide" | "land" | "end";
const ACTIVE: Record<Phase, 0 | 1 | 2> = { hello: 0, pick: 0, fill: 0, week: 0, slip: 0, ronit: 1, back: 0, state: 2, wide: 2, land: 2, end: 2 };
const PICKS: [GoalId, string][] = [["people", H.chess], ["move", H.walk], ["family", H.family], ["create", IMG.choir!], ["learn", IMG.phone!], ["give", IMG.give!]];
const wait = (ms: number) => new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion:reduce)").matches ? 60 : ms));

/** שבוע שלם לפי מה שנבחר: שירות אחד לכל מטרה, בלי התנגשויות, בתוך הסל, ובכמה שיותר ימים שונים.
 *  משאירים מרווח קטן בסל, כדי שאפשר יהיה להחליף שירות כשמשהו לא עובד. */
function plan(w: World, p: Person, gs: GoalId[]): Service[] {
  const lists = gs.map((g) => {
    const xs = ranked(w, { ...p, goals: [g] }).filter((m) => !m.block && tpl(m.s).kind !== "product" && tpl(m.s).goals.includes(g) && !tpl(m.s).helps.includes("fall"));
    const own = xs.filter((m) => tpl(m.s).goals[0] === g);
    return (own.length ? own : xs).slice(0, 6).map((m, i) => ({ s: m.s, i }));
  });
  let best: Service[] = [];
  let top = -1e9;
  const walk = (k: number, pick: Service[], pts: number, rank: number) => {
    if (k === lists.length) {
      const v = pick.length * 100 + new Set(pick.flatMap((s) => s.days)).size * 6 - rank * 2;
      if (v > top) { top = v; best = pick; }
      return;
    }
    for (const { s, i } of lists[k]!) {
      const m = pts + perMonth(s);
      if (m > WALLET - 20 || pick.some((o) => o.tpl === s.tpl || (o.days.some((d) => s.days.includes(d)) && Math.abs(slot(o) - slot(s)) < 1.25))) continue;
      walk(k + 1, [...pick, s], m, rank + i);
    }
    walk(k + 1, pick, pts, rank);
  };
  walk(0, [], 0, 0);
  return best;
}

interface Idea { id: string; title: string; sub: string; proof?: string; fixes: Fix[]; s: Service }
/** שלוש הצעות לכל היותר, מתוך אותן אפשרויות שהמלווה רואה בתיק */
function ideas(w: World, p: Person, b: BarrierId): Idea[] {
  const e = slipOf(w, p);
  if (!e) return [];
  const cur = svcOf(w, e.svc);
  const opts = options(w, p, e, [b]).filter((o) => o.s && o.fix.k === "swap");
  const out: Idea[] = [];
  const line = (o: Option) => o.sub;
  for (const o of opts.slice(0, 1)) {
    const pal = helpers(w, p, o.s!, [b, "alone"]).find((x) => x.fix.k === "buddy");
    out.push({ id: o.id, title: `${tpl(o.s!).name}${pal && pal.fix.k === "buddy" ? `, יחד עם ${pal.fix.buddy}` : ""}`, sub: line(o), proof: o.proof, s: o.s!, fixes: [o.fix, ...(pal ? [pal.fix] : [])] });
  }
  const bars = options(w, p, e, [b]).find((o) => o.s && tpl(o.s).key === "bars");
  for (const h of helpers(w, p, cur, [b, "alone"])) {
    if (out.length >= 3) break;
    if (h.fix.k === "buddy" && out.some((x) => x.id === "pal")) continue;
    if (h.fix.k === "remind" && b !== "digital" && out.length >= 2) continue;
    out.push({ id: h.fix.k === "buddy" ? "pal" : h.id, title: `להישאר ב${tpl(cur).short}. ${h.title}`, sub: h.sub, s: cur, fixes: [h.fix] });
  }
  if (bars && out.length < 3) out.push({ id: "bars", title: bars.title, sub: bars.sub, s: bars.s!, fixes: [bars.fix] });
  return out;
}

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
  // אחרי עשר דקות בלי נגיעה חוזרים להתחלה, כדי שמצגת לא תיעצר באמצע שיחה
  useEffect(() => {
    if (ph === "hello") return;
    let t = 0;
    const arm = () => { clearTimeout(t); t = window.setTimeout(restart, 600000); };
    arm();
    addEventListener("pointerdown", arm);
    return () => { clearTimeout(t); removeEventListener("pointerdown", arm); };
  }, [ph]);
  function restart() {
    reset();
    setPicked([]); setWhy(null); setBefore(null); setBusy(false); setPh("hello");
  }
  const start = () => { reset(); act({ t: "guide", k: "start" }); setPicked([]); setWhy(null); setPh("pick"); };
  const toggle = (g: GoalId) => setPicked((x) => (x.includes(g) ? x.filter((y) => y !== g) : x.length < 3 ? [...x, g] : x));
  const fill = async () => {
    setPh("fill"); setBusy(true);
    act({ t: "goals", pid: HAIM, goals: picked, barriers: ["digital"], role: "citizen" });
    for (const s of plan(w, person(w, HAIM), picked)) {
      await wait(650);
      if (!alive.current) return;
      act({ t: "enroll", pid: HAIM, svc: s.id, role: "citizen" });
    }
    await wait(500);
    if (alive.current) { setBusy(false); setPh("week"); }
  };
  const slip = async () => {
    setBusy(true);
    for (let i = 0; i < 2; i++) { act({ t: "tick", days: 7 }); await wait(500); if (!alive.current) return; }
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
    pick: "אתם חיים. מה חשוב לכם? בחרו שלושה", fill: "השבוע של חיים מתמלא", week: "זה השבוע שחיים בחר. עכשיו נראה אם הוא מחזיק",
    slip: "אחרי שבועיים משהו נעצר. מה קרה לחיים?", ronit: "עכשיו אתם רונית. מה תציעו לחיים?", back: busy ? "חיים אישר. עוד שבוע עובר" : "חיים חזר",
    state: "עכשיו אתם הרשות. חיים הוא אחד מאלף", wide: busy ? "ארבעה שבועות קדימה" : "החלטה אחת, והתור התקצר", land: "עכשיו אתם המדינה. מה עובד, ומתי מרחיבים?",
  };
  const step = { pick: 0, fill: 0, week: 0, slip: 0, ronit: 1, back: 1, state: 2, wide: 2, land: 3 }[ph as Exclude<Phase, "hello" | "end">];
  return (
    <main className="show" data-on={on}>
      <header>
        <h1 aria-live="polite">{say[ph]}</h1>
        <ol className="pg" aria-label="שלבים">{["האדם", "המלווה", "הרשות", "המדינה"].map((t, i) => <li key={t} className={i <= step ? "z" : ""} aria-current={i === step ? "step" : undefined}><b className="num">{i + 1}</b>{t}</li>)}</ol>
        <button type="button" onClick={restart}><Icon n="RotateCcw" s={18} />מהתחלה</button>
      </header>
      <div className="tri">
        <section className={`pn hm${on === 0 ? " on" : ""}`} aria-label="חיים">
          <Haim w={w} h={h} ph={ph} picked={picked} toggle={toggle} fill={fill} slip={slip} tell={tell} why={why} busy={busy} next={() => setPh("state")} />
        </section>
        <section className={`pn rn${on === 1 ? " on" : ""}`} aria-label="רונית, המלווה"><Ronit w={w} h={h} ph={ph} why={why} choose={choose} /></section>
        <section className={`pn st${on === 2 ? " on" : ""}`} aria-label={ph === "land" ? "המדינה" : "הרשות"}><StatePane w={w} ph={ph} why={why} need={need} decide={decide} before={before} busy={busy} land={land} finish={finish} /></section>
      </div>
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
        <button type="button" className="ln" onClick={() => go("home")}>ישר למערכת, לפי תפקיד</button>
      </div>
      <small>המערכת עובדת. חיים והנתונים בדויים.</small>
    </main>
  );
}

function Haim({ w, h, ph, picked, toggle, fill, slip, tell, why, busy, next }: { w: World; h: Person; ph: Phase; picked: GoalId[]; toggle: (g: GoalId) => void; fill: () => void; slip: () => void; tell: (b: BarrierId) => void; why: BarrierId | null; busy: boolean; next: () => void }) {
  const xs = active(h);
  const bad = ph === "slip" || ph === "ronit" ? slipOf(w, h) : undefined;
  const wa = wallet(w, h);
  const month = xs.reduce((a, e) => a + perMonth(svcOf(w, e.svc)), 0);
  const last = xs.length ? tpl(svcOf(w, xs[xs.length - 1]!.svc)) : null;
  const hero = ph === "pick" || !last ? H.alone : bad ? H.alone : ph === "back" ? imgOf(HAIM, tpl(svcOf(w, (xs.find((e) => e.buddy) ?? xs[xs.length - 1]!).svc))) : imgOf(HAIM, last);
  return (
    <>
      <figure className="hero"><img key={hero} src={hero} alt="" /><figcaption><b>חיים</b><span>הטלפון שלו</span></figcaption></figure>
      <div className="in">
        {ph === "pick" ? (
          <>
            <div className="gl" role="group" aria-label="מה חשוב לחיים">
              {PICKS.map(([g, im]) => { const i = picked.indexOf(g); return (
                <button type="button" key={g} aria-pressed={i >= 0} disabled={i < 0 && picked.length === 3} onClick={() => toggle(g)}><img src={im} alt="" /><span>{GOALS[g].self}</span>{i >= 0 && <em>{i + 1}</em>}</button>); })}
            </div>
            <Btn v="main" big wide disabled={picked.length < 3} onClick={fill}>{picked.length < 3 ? `עוד ${3 - picked.length}` : "לבנות את השבוע"}</Btn>
          </>
        ) : (
          <>
            <Week w={w} h={h} bad={bad?.id} tight={ph === "slip"} />
            {ph !== "slip" && <div className="pt"><Meter {...wa} used={0} held={month} total={WALLET} /><span className="num">{month} מתוך {WALLET} נקודות בחודש</span></div>}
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
            <div key={e.id} className={`ac${bad === e.id ? " off" : ""}`} style={{ borderColor: bad === e.id ? undefined : CATS[t.cat].c }}>
              <img src={imgOf(HAIM, t)} alt="" /><span>{t.short}</span><small className="num">{bad === e.id ? "לא הגיע" : came && w.day > e.start ? <><Icon n="Check" s={13} />{s.hour}</> : s.hour}</small>
            </div>); }) : <div className="no">לבד בבית</div>}
        </li>); })}
    </ol>
  );
}

function Ronit({ w, h, ph, why, choose }: { w: World; h: Person; ph: Phase; why: BarrierId | null; choose: (i: Idea) => void }) {
  const n = w.people.filter((p) => p.comp === RONIT).length;
  const q = useCalc((x) => queue(x, RONIT).length);
  const xs = useMemo(() => (ph === "ronit" && why ? ideas(w, h, why) : []), [ph, why, w.day]);
  const log = w.log.filter((l) => l.pid === HAIM && l.kind !== "view" && (ph !== "back" || l.kind === "act")).slice(ph === "back" ? -3 : -5).reverse();
  const e = slipOf(w, h);
  const good = active(h).filter((x) => x.id !== e?.id && x.att.some((a) => a[1] === "came"))[0];
  return (
    <>
      <figure className="hero sm"><img src={H.ronit} alt="" /><figcaption><b>רונית</b><span>מלווה {n} אנשים</span></figcaption></figure>
      <div className="in">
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
          <p className="ct"><b className="num">{q}</b> אנשים צריכים אותה היום. {n - q} בסדר.</p>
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
    <div className="in">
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
    <div className="in">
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

const DONE = ["בחירה, התאמה וחלופות, עם סיבה לכל הצעה", "עבודת המלווה: למי להתקשר ומה להציע", "נוכחות, אספקה וחישוב תשלום למפעיל", "מדידה בכניסה ואחרי שלושה חודשים", "הרשאות לפי תפקיד, והפרדה בין רשויות", "הקמת שכונה ותנאים להרחבה"];
const LEFT = ["הזדהות ממשלתית וזכאות אוטומטית", "חיבור למערכת הכספים", "ענן מאושר, ניטור ומבדק חדירה", "בדיקת משתמשים ונגישות בידי מומחה", "מעבר מ-16,000 משתתפים להיקף ארצי"];
/** הסיכום: מה ראינו בהדגמה, מה נמדד באמת, ומה כבר בנוי. שלושה דברים שלא מתערבבים */
function End({ w, restart }: { w: World; restart: () => void }) {
  const h = person(w, HAIM);
  const xs = active(h);
  const came = h.enr.reduce((a, e) => a + e.att.filter((x) => x[1] === "came").length, 0);
  const days = new Set(xs.flatMap((e) => svcOf(w, e.svc).days)).size;
  return (
    <main className="fin">
      <header>
        <img src={H.walk} alt="" />
        <div><div className="bl"><Mark s={38} /><b>הסל האישי</b><span>מגמלה לצמיחה</span></div>
          <h1>משירות אחיד ל-410 אלף זכאי סיעוד, לשבוע שנבנה סביב אדם אחד.</h1>
          <div className="row wrap"><button type="button" className="btn big cta" onClick={() => go("home")}>לראות את המערכת לפי תפקיד</button><button type="button" className="btn big gh" onClick={restart}><Icon n="RotateCcw" s={20} />להתחיל מחדש</button></div></div>
      </header>
      <div className="cards">
        <section className="card pad col">
          <div className="row sp wrap"><h2><i className="num">1</i>מה ראיתם עכשיו</h2><Tag tone="amber">הדגמה, נתונים בדויים</Tag></div>
          <ul className="four">
            <li><b>בחירה</b>{h.goals.map((g) => GOALS[g].about).join(", ")}</li>
            <li><b>התאמה</b>{xs.map((e) => tpl(svcOf(w, e.svc)).short).join(", ")}</li>
            <li><b>עצמאות</b>{days} ימים בשבוע עם סיבה לצאת</li>
            <li><b>התמדה</b>{came} מפגשים ב-{Math.round(w.day / 7)} שבועות</li>
          </ul>
        </section>
        {evidence && (
          <section className="card pad col evs">
            <div className="row sp wrap"><h2><i className="num">2</i>מה כבר נמדד בירושלים</h2><Tag tone="green">פיילוט, אנשים אמיתיים</Tag></div>
            {evidence.lead && <p>{evidence.lead}</p>}
            <ul>{evidence.items.map((x) => <li key={x.big}><b className="num">{x.from && <s>{x.from}<Icon n="ArrowLeft" s={22} /></s>}{x.big}</b><span>{x.text}</span></li>)}</ul>
            <small className="mut">{evidence.source}</small>
          </section>
        )}
        <section className="card pad col">
          <h2><i className="num">{evidence ? 3 : 2}</i>מה כבר בנוי, ומה נשאר לספק</h2>
          <div className="dl"><div><h3>כבר עובד</h3><ul className="facts">{DONE.map((t) => <li key={t}><Icon n="CircleCheck" s={18} /><span>{t}</span></li>)}</ul></div>
            <div><h3>נשאר לבנות</h3><ul className="facts lf">{LEFT.map((t) => <li key={t}><Icon n="CircleDashed" s={18} /><span>{t}</span></li>)}</ul></div></div>
          <p className="mut">ההתאמה עובדת לפי כללים גלויים עם גרסה, ולא לפי מודל סגור. כל הצעה באה עם סיבה, אדם מחליט, ויש בדיקה שהיא הוגנת בין קבוצות.</p>
          <div className="row wrap"><Btn icon="Calculator" onClick={() => go("state-scale")}>מה צריך להרחבה, וכמה זה עולה</Btn><Btn icon="Scale" onClick={() => go("state-rules")}>הכללים, הבקרה ומי רואה מה</Btn></div>
        </section>
      </div>
    </main>
  );
}
