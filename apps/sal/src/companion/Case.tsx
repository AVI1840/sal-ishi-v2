import { useEffect, useState, type ReactNode } from "react";
import { active, came, full, hits, nextOf, open, perMonth, person, ptsOf, say, svcOf, tpl, trailing, util30, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, BARRIER_IDS, ASK, CATS, GOALS, GOAL_IDS, SAT, T, WALLET } from "@sal-ishi/engine/data";
import { ideas, lately, profile, shift, type Idea, type ServiceState } from "@sal-ishi/engine/insight";
import { detect } from "@sal-ishi/engine/core";
import { helpers, options } from "@sal-ishi/engine/fixes";
import { CASE, CASE_IDS, NOPE, others, OVER, OVERS, swaps } from "@sal-ishi/engine/fit";
import { whyFor } from "@sal-ishi/engine/reason";
import { missingIn, recommend, type Match } from "@sal-ishi/engine/match";
import { when } from "@sal-ishi/engine/world";
import { flag, nextMeasure, REASON, type Item } from "@sal-ishi/engine/triage";
import type { BarrierId, CaseId, Enrollment, GoalId, Fix, OverId, Person, World } from "@sal-ishi/engine/types";
import { ago, dm, DOW, MONTHS, date, monthStart, pct, rel, wd } from "@sal-ishi/engine/util";
import { Dial } from "../ui/Dial";
import { Invite } from "../ui/Invite";
import { REMOTE } from "../link";
import { act, useCalc } from "../store";
import { myComp } from "../me";
import { go } from "../nav";
import { Avatar, Btn, CatTag, Icon, imgOf, Meter, Sheet, Tag } from "../ui/kit";
import { CareSheet, Journey, Time } from "./Journey";
import { CARE, careNow, STAGE, stageOf, suggestStage } from "@sal-ishi/engine/care";
import { Track } from "./Track";

const LEVEL = { 1: "רמה 1", 2: "רמה 2", 3: "רמה 3" };
const KIND: Record<string, string> = { came: "הגעה", missed: "אי הגעה", cancelled: "ביטול מראש", provider: "ביטול של המפעיל" };

export function Case({ w, pid, next, back, sub }: { w: World; pid: string; next?: Item; back: () => void; /** בתוך מסך היום: לכותרת הדף כבר יש h1 */ sub?: boolean }) {
  const p = person(w, pid);
  const [call, setCall] = useState<{ idea?: Idea } | null>(null);
  const [fin, setFin] = useState<string | null>(null);
  const [rep, setRep] = useState(false);
  // בטלפון הרשימה נעלמת כשהתיק נפתח, ולכן המיקוד עובר לתיק במקום ללכת לאיבוד
  useEffect(() => { if (matchMedia("(max-width:1000px)").matches) document.querySelector<HTMLElement>(".case")?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!w.log.some((l) => l.day === w.day && l.kind === "view" && l.pid === pid)) act({ t: "view", pid });
  }, [pid, w.day]);
  const it = useCalc((x) => flag(x, person(x, pid)), [pid]);
  const talked = p.handled === w.day;
  const Name = sub ? "h2" : "h1";
  const st = stageOf(p)?.n;
  const answer = (idea?: Idea) => { setFin(null); setCall({ idea }); document.querySelector(".case")?.scrollIntoView({ block: "start" }); };
  return (
    <div className="page">
      <section className="card pad who-card">
        <div className="hd">
          <button type="button" className="x" onClick={back} aria-label="חזרה לרשימה"><Icon n="ArrowRight" /></button>
          <Avatar p={p} s={54} />
          <div className="grow">
            <Name className="pn">{full(p)}</Name>
            <p className="mut">גיל {p.age}, {LEVEL[p.level]}{p.alone ? `, ${say(p, "גר", "גרה")} לבד` : ""}{p.mobility === "walker" ? ", הליכון" : p.mobility === "home" ? ", בבית" : ""}. {p.lang}. {p.channel === "app" ? "באפליקציה" : "בטלפון בלבד"}. בתוכנית {ago(w.day - p.joined).replace("לפני ", "")}. שיחה אחרונה {ago(w.day - p.lastContact)}.</p>
          </div>
          {p.goals.length > 0 && (p.hospital === undefined ? <Btn v="quiet" icon="TriangleAlert" onClick={() => setRep(true)}>לדווח</Btn> : <Btn onClick={() => act({ t: "hospital", pid: p.id, on: false })}>{say(p, "חזר הביתה", "חזרה הביתה")}</Btn>)}
        </div>
        {p.goals.length > 0 && <ol className="steps4" aria-label={st ? `שלב ${st} מתוך 4: ${STAGE[st].name}` : "עוד לא אושר שלב"}>{([1, 2, 3, 4] as const).map((n) => <li key={n} className={n === st ? "on" : st && n < st ? "was" : ""} aria-current={n === st ? "step" : undefined}>{STAGE[n].name}</li>)}</ol>}
        {(p.phone || p.contact?.phone) && <div className="row wrap"><Dial phone={p.phone} />{p.contact?.phone && <Dial phone={p.contact.phone} who={p.contact.name || "איש הקשר"} />}{REMOTE && p.phone && <Invite p={p} />}</div>}
        {p.goals.length > 0 && !call && !fin && !talked && (
          <div className="row wrap">
            <Btn v="main" big icon="PhoneCall" onClick={() => answer()}>{say(p, "ענה", "ענתה")}, לתעד שיחה</Btn>
            <Btn big icon="PhoneMissed" onClick={() => act({ t: "noanswer", pid: p.id })}>{say(p, "לא ענה", "לא ענתה")}</Btn>
            <Book w={w} p={p} big />
          </div>
        )}
        {p.tries > 0 && p.goals.length > 0 && <p className="sm">{p.tries === 1 ? "ניסיון אחד" : `${p.tries} ניסיונות`} בלי מענה. {p.tries >= 3 ? "הצעד הבא הוא ביקור בית." : ""}</p>}
      </section>
      {rep && <Report p={p} close={() => setRep(false)} />}
      {!p.goals.length ? <Welcome w={w} p={p} it={it} /> : <>
      {(fin || talked) && !call && (
        <section className="done" role="status">
          <h2 className="row"><Icon n="CircleCheck" s={24} />{fin ?? "הקשר של היום נרשם"}</h2>
          <p>{p.enr.some((e) => e.status === "proposed") ? `ההצעה מחכה ל${p.first} באפליקציה. אם אין תשובה תוך יומיים, הפנייה חוזרת אלייך.` : "אם יופיע סימן חדש, הפנייה תיפתח שוב לבד."}</p>
          <div className="col" style={{ gap: 6 }}><b>כמה זמן זה לקח?</b><Time w={w} p={p} /></div>
          <div className="row wrap">
            {next && <Btn v="main" onClick={() => go(`companion-today_${next.p.id}`)}>לפנייה הבאה: {full(next.p)}</Btn>}
            <Btn onClick={() => answer()}>לתעד שיחה נוספת</Btn>
          </div>
        </section>
      )}
      {call && <Call w={w} p={p} it={it} idea={call.idea} close={() => setCall(null)} done={(t) => { setCall(null); setFin(t); document.querySelector(".case")?.scrollIntoView({ block: "start" }); }} />}
      <div className="now-do">
        <Now w={w} p={p} it={it} />
        {!call && <Do w={w} p={p} it={it} pick={answer} />}
      </div>
      <Parts w={w} p={p} />
      <Shift p={p} />
      <details className="card fold more" open={it?.r === "measure" || it?.r === "wake" || it?.r === "regress" || it?.r === "half"}>
        <summary><h2>עוד על {p.first}</h2><span className="mut">הסל, פרטים, המלצות, ליווי, מדידות, אישורים וההיסטוריה</span><Icon n="ChevronDown" /></summary>
        <div className="col pad">
          <Basket w={w} p={p} />
          <Guest w={w} p={p} />
          <Fold title="פרטים ואיש קשר" sum={[p.phone, p.contact && `${p.contact.name}, ${p.contact.rel}`].filter(Boolean).join(". ")}><Details key={JSON.stringify([p.id, p.phone, p.address, p.contact, p.lang])} p={p} /></Fold>
          <Recs w={w} p={p} />
          <Fold title="הליווי וההתקדמות" sum={`${CARE[careNow(p)].name}${stageOf(p) ? `, שלב ${stageOf(p)!.n}: ${STAGE[stageOf(p)!.n].name}` : ""}`} open={it?.r === "wake" || it?.r === "half" || it?.r === "regress" || it?.r === "stage"}><Journey w={w} p={p} /></Fold>
          <Fold title="מה השתנה" sum={p.meas.length > 1 ? `${p.meas.length} מדידות` : p.meas.length ? "נמדד בכניסה" : "עוד לא נמדד"} open={it?.r === "measure"}><Measures w={w} p={p} /></Fold>
          <Fold title="אישורים ובקשות" sum={(w.ops.req ?? []).some((r) => r.pid === p.id && r.st === "open") ? "יש בקשה פתוחה" : p.disc ? `הנחה של ${p.disc.pct}%` : "הנחה, ארוחות, תרומה, ערר"}><Track w={w} p={p} /></Fold>
          <Fold title="מה קרה עד היום" sum={`${came(p, monthStart(w.day), w.day + 1)} הגעות החודש`}><Life w={w} p={p} /></Fold>
        </div>
      </details></>}
    </div>
  );
}

const STATE: Record<ServiceState, [string, string]> = { works: ["כאן עובד", "green"], part: ["חלקי", ""], stuck: ["כאן נתקע", "amber"] };
/** מה קורה עכשיו: למה הפנייה, כל פעילות וההגעות בה, ו-12 שבועות */
function Now({ w, p, it }: { w: World; p: Person; it: Item | null }) {
  const x = useCalc((y) => lately(y, person(y, p.id)), [p.id]);
  const max = Math.max(4, ...x.weeks);
  return (
    <section className="card pad col" aria-label="מה קורה עכשיו">
      <div className="row sp wrap"><h2>מה קורה עכשיו</h2>{it && <Tag tone={REASON[it.r].tone}>{REASON[it.r].rule}</Tag>}</div>
      <p><b>{it ? it.title : "אין פנייה פתוחה"}</b></p>
      <ul className="facts">{facts(w, p, it).map(([ic, t]) => <li key={t}><Icon n={ic} s={18} /><span>{t}</span></li>)}</ul>
      {x.services.length ? <ul className="srows">{x.services.map((v) => {
        const t = tpl(svcOf(w, v.e.svc));
        const [name, tone] = STATE[v.state];
        return (
          <li key={v.e.id} className={v.state}>
            <img src={imgOf(t)} alt="" />
            <span><b>{t.short}</b><br /><Tag tone={tone}>{name}</Tag>{v.state === "stuck" && v.hits.length > 0 && <span className="sm mut"> {v.hits.map((b) => BARRIERS[b].about).join(", ")}</span>}</span>
            <span className="dots" role="img" aria-label={`מפגשים אחרונים: ${v.last.map((a) => KIND[a]).join(", ") || "עוד לא היו"}`}>{v.last.map((a, i) => <i key={i} className={a} />)}</span>
          </li>);
      })}</ul> : <p className="mut">אין פעילות פתוחה.</p>}
      <div className="weeks" role="img" aria-label={`הגעות בשבוע, 12 שבועות: ${x.weeks.join(", ")}`}>{x.weeks.map((n, i) => <i key={i} className={i > 7 ? "new" : ""} style={{ height: `${Math.max(5, (n / max) * 100)}%` }} />)}</div>
      <p className="sm mut">הגעות בשבוע, 12 שבועות. ניצול הסל ב-30 יום: {pct(util30(w, p))}</p>
    </section>
  );
}
/** מה כדאי לעשות: ההחלטה שמחכה, משפט פתיחה ועד שלוש הצעות. שום דבר לא נרשם לפני תיעוד השיחה */
function Do({ w, p, it, pick }: { w: World; p: Person; it: Item | null; pick: (i: Idea) => void }) {
  const [care, setCare] = useState(false);
  const sug = useCalc((x) => suggestStage(x, person(x, p.id)), [p.id]);
  const xs = useCalc((x) => ideas(x, person(x, p.id), flag(x, person(x, p.id))), [p.id]);
  const decide = it?.r === "wake" || it?.r === "half";
  return (
    <section className="card pad col todo" aria-label="מה כדאי לעשות">
      {care && <CareSheet w={w} p={p} close={() => setCare(false)} />}
      <h2>מה כדאי לעשות</h2>
      {(it?.r === "stage" || decide || it?.r === "safe") && <div className="row wrap">
        {it.r === "stage" && <Btn v="main" big icon="Check" onClick={() => act({ t: "stage", pid: p.id, n: sug.n, lead: stageOf(p)?.lead })}>לאשר שלב {sug.n}</Btn>}
        {decide && <Btn v="main" big icon="Check" onClick={() => setCare(true)}>להחליט על הליווי</Btn>}
        {it.r === "safe" && <><Btn v="main" big icon="Check" onClick={() => act({ t: "limit", pid: p.id, st: "ok" })}>בורר, אפשר להציע</Btn><Btn big onClick={() => act({ t: "limit", pid: p.id, st: "no" })}>בורר, לא להציע</Btn></>}
      </div>}
      <div><p className="sm mut">אפשר לפתוח כך:</p><p className="bubble">"{opener(p, it, w)}"</p></div>
      {xs.length > 0 && <div className="col ideas" style={{ gap: 8 }}>{xs.map((x) => (
        <button type="button" key={x.id} className="idea" onClick={() => pick(x)}>
          <span className="by">{x.agent}</span>
          <b>{x.what}</b>
          <span className="mut sm">{x.why}</span>
          <span className="basis sm"><Icon n="Check" s={16} />{x.basis}</span>
        </button>))}</div>}
      <p className="sm mut">{xs.length ? "לחיצה על הצעה פותחת את תיעוד השיחה איתה. " : ""}ההצעות לפי כללים גלויים ומה שקרה אצל אחרים. ההחלטה שלך ושל {p.first}.</p>
    </section>
  );
}
/** פרופיל בארבעה חלקים */
function Parts({ w, p }: { w: World; p: Person }) {
  const x = useCalc((y) => profile(y, person(y, p.id)), [p.id]);
  return (
    <div className="parts">
      <section className="a"><h3><Icon n="Heart" s={18} />מה מניע {say(p, "אותו", "אותה")}</h3><ul>{x.motives.map((m, i) => <li key={m.g}>{GOALS[m.g].about}{i === 0 && <small>הכי חשוב, לפי מה {say(p, "שאמר", "שאמרה")}</small>}</li>)}</ul></section>
      <section className="b"><h3><Icon n="Sparkles" s={18} />כוחות</h3><ul>{x.strengths.map((s) => <li key={s.name}>{s.name}<small>{s.fact}</small></li>)}{!x.strengths.length && <li>עוד לא נאסף<small>לשאול: מה הולך לך טוב?</small></li>}</ul></section>
      <section className="c"><h3><Icon n="Flag" s={18} />אתגרים</h3><ul>{x.challenges.map((c) => <li key={c.b}>{c.text}<small>פתוח {c.days} ימים</small></li>)}{!x.challenges.length && <li>אין קושי פתוח</li>}</ul></section>
      <section className="d"><h3><Icon n="Clock" s={18} />איך נוח {say(p, "לו", "לה")}</h3><ul>{x.convenient.map((c) => <li key={c}>{c}</li>)}</ul></section>
    </div>
  );
}
/** שש המדידות, מהכניסה עד היום. נקודות ומילה, לא רק צבע */
function Shift({ p }: { p: Person }) {
  const xs = shift(p);
  const two = p.meas.length > 1;
  return (
    <section className="card pad col">
      <h2>{two ? "מה השתנה מאז הכניסה" : "נקודת הכניסה"}</h2>
      {xs.length ? <ul className="ms">{xs.map((r) => {
        const word = r.dir === "up" ? "השתפר" : r.dir === "down" ? "ירד" : r.dir === "same" ? "ללא שינוי" : "";
        return (
          <li key={r.id}><span>{r.name}</span>
            <span className="lv" role="img" aria-label={`${r.from} מתוך 3 בכניסה${two ? `, עכשיו ${r.to}, ${word}` : ""}`}>{[1, 2, 3].map((n) => <i key={n} className={n <= Math.min(r.from, r.to) ? "on" : n <= r.to ? "up" : n <= r.from ? "down" : ""} />)}</span>
            <small className={r.dir === "down" ? "late" : "mut"}>{word}</small>
          </li>);
      })}</ul> : <p className="mut">עוד לא נמדד. שש שאלות בשיחת ההיכרות.</p>}
    </section>
  );
}
/** מפגשים שהגיעו אליהם אורחים. משייכים את האדם, ורק אז נרשמים הגעה וחיוב. המנוע בודק ומסביר */
function Guest({ w, p }: { w: World; p: Person }) {
  const slots = (w.agg?.["guests|"] ?? []) as { svc: string; day: number; left: number }[];
  if (!slots.length) return null;
  return (
    <Fold title="אורח במפגש" sum={slots.length === 1 ? "מפגש אחד עם אורח שלא שויך" : `${slots.length} מפגשים עם אורחים שלא שויכו`}>
      <ul className="pad sessions">{slots.map((x) => {
        const s = w.services.find((y) => y.id === x.svc);
        return s && <li key={x.svc + x.day}><span><b>{tpl(s).name}, {DOW[wd(x.day)]} {dm(x.day)}</b><br /><span className="sm mut">{x.left === 1 ? "אורח אחד" : `${x.left} אורחים`}</span></span>
          <Btn onClick={() => act({ t: "guest", svc: x.svc, day: x.day, pid: p.id })}>זה היה {p.first}</Btn></li>;
      })}</ul>
    </Fold>
  );
}
/** עדכון תוך כדי שיחה. רק מה שהשתנה נשלח, והמנוע בודק */
function Details({ p }: { p: Person }) {
  const [phone, setPhone] = useState(p.phone ?? "");
  const [address, setAddress] = useState(p.address ?? "");
  const [c, setC] = useState(p.contact ?? { name: "", rel: "", phone: "" });
  const [lang, setLang] = useState(p.lang);
  const was = p.contact ?? { name: "", rel: "", phone: "" };
  const change = {
    ...(phone !== (p.phone ?? "") ? { phone } : {}),
    ...(address !== (p.address ?? "") ? { address: address.trim() } : {}),
    ...(c.name !== was.name || c.rel !== was.rel || c.phone !== was.phone ? { contact: c } : {}),
    ...(lang !== p.lang ? { lang } : {}),
  };
  return (
    <form className="col form pad" onSubmit={(e) => { e.preventDefault(); act({ t: "edit", pid: p.id, ...change }); }}>
      <div className="row wrap"><label className="grow"><b>טלפון</b><input type="tel" className="inp" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} /></label><label className="grow"><b>שפה</b><select value={lang} onChange={(e) => setLang(e.target.value)}>{[...new Set(["עברית", "ערבית", "רוסית", p.lang])].map((l) => <option key={l}>{l}</option>)}</select></label></div>
      <label><b>כתובת</b><input type="text" value={address} maxLength={120} onChange={(e) => setAddress(e.target.value)} /></label>
      <div className="row wrap"><label className="grow"><b>איש קשר</b><input type="text" value={c.name} maxLength={60} onChange={(e) => setC({ ...c, name: e.target.value })} /></label><label className="grow"><b>קרבה</b><input type="text" value={c.rel} maxLength={30} onChange={(e) => setC({ ...c, rel: e.target.value })} /></label></div>
      <label><b>טלפון איש קשר</b><input type="tel" className="inp" dir="ltr" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></label>
      <div><button className="btn main" disabled={!Object.keys(change).length}>לשמור</button></div>
    </form>
  );
}
/** חלק של התיק שנפתח לפי צורך. נפתח לבד כשהפנייה של היום עוסקת בו */
function Fold({ title, sum, open: o = false, children }: { title: string; sum: string; open?: boolean; children: ReactNode }) {
  return <details className="card fold" open={o}><summary><h2>{title}</h2><span className="mut">{sum}</span><Icon n="ChevronDown" /></summary>{children}</details>;
}
/** דיווח על אשפוז או על אירוע. בחירה אחת, בלי טקסט חופשי */
function Report({ p, close }: { p: Person; close: () => void }) {
  const [k, setK] = useState<CaseId | "hospital" | null>(null);
  return (
    <Sheet title="מה קרה?" onClose={close} foot={<Btn v="main" big wide disabled={!k} onClick={() => { act(k === "hospital" ? { t: "hospital", pid: p.id, on: true } : { t: "case", nb: p.nb, pid: p.id, k: k!, role: "companion" }); close(); }}>{k === "hospital" ? "לדווח אשפוז" : "לדווח לרכז"}</Btn>}>
      <div className="col">
        <div className="col" role="radiogroup" aria-label="מה קרה" style={{ gap: 8 }}>{(["hospital", ...CASE_IDS] as const).map((x) => <button type="button" role="radio" key={x} aria-checked={k === x} className="opt" onClick={() => setK(x)}><i className="k">{k === x && <Icon n="Check" s={14} />}</i><b>{x === "hospital" ? "אשפוז" : CASE[x].name}</b><span>{x === "hospital" ? "המפגשים מוקפאים, והנקודות חוזרות" : CASE[x].urgent ? "מגיע לרכז עכשיו, ונשאר פתוח עד שטופל" : "הרכז בודק מול המפעיל"}</span></button>)}</div>
        <p className="sm mut">בסכנה מיידית מתקשרים קודם למוקד החירום. פרטים רפואיים לא נרשמים כאן.</p>
      </div>
    </Sheet>
  );
}
const AVOID = [["no", "לא"], ["yes", "כן"], ["maybe", "לא בטוח"]] as const;

/** שיחת היכרות: מה חשוב, מה מקשה, איך נוח לדבר, ושש שאלות המדידה. בלי מדידת כניסה לא פותחים סל */
function Welcome({ w, p, it }: { w: World; p: Person; it: Item | null }) {
  const [g, setG] = useState<GoalId[]>([]);
  const [bs, setBs] = useState<BarrierId[]>([]);
  const [ch, setCh] = useState<"app" | "phone">("phone");
  const [a, setA] = useState<(number | null)[]>(ASK.map(() => null));
  const [ok, setOk] = useState(false);
  const [av, setAv] = useState<(typeof AVOID)[number][0] | null>(null);
  const [when_, setWhen] = useState<"am" | "pm" | null>(null);
  const left = [g.length < 1 && "מה חשוב", av === null && "שאלת הבטיחות", a.some((x) => x === null) && `${a.filter((x) => x === null).length} שאלות`, !ok && "הסכמה"].filter(Boolean);
  const flip = <X,>(xs: X[], x: X, max = 9) => (xs.includes(x) ? xs.filter((y) => y !== x) : xs.length < max ? [...xs, x] : xs);
  return (
    <section className="card" aria-label="שיחת היכרות">
      <div className="step"><h2>שיחת היכרות</h2><p className="mut">{p.phone ? `טלפון: ${p.phone}. ` : ""}אפשר לפתוח כך: "{opener(p, it, w)}"</p><div className="row wrap"><Btn icon="PhoneMissed" onClick={() => act({ t: "noanswer", pid: p.id })}>{say(p, "לא ענה", "לא ענתה")}</Btn><Book w={w} p={p} />{p.tries > 0 && <span className="sm mut"> {p.tries === 1 ? "ניסיון אחד" : `${p.tries} ניסיונות`}</span>}</div></div>
      <div className="step"><h2>מה חשוב {say(p, "לו", "לה")}</h2><p className="sm mut">עד שלושה, לפי הסדר</p><div className="chips" role="group" aria-label="מה חשוב">{GOAL_IDS.map((x) => <button type="button" className="chip" key={x} aria-pressed={g.includes(x)} onClick={() => setG(flip(g, x, 3))}>{g.includes(x) && <b className="num">{g.indexOf(x) + 1}</b>}{GOALS[x].about}</button>)}</div></div>
      <div className="step"><h2>מה מקשה</h2><div className="chips" role="group" aria-label="מה מקשה">{BARRIER_IDS.map((x) => <button type="button" className="chip" key={x} aria-pressed={bs.includes(x)} onClick={() => setBs(flip(bs, x))}>{BARRIERS[x].about}</button>)}</div></div>
      <div className="step"><h2>האם אמרו {say(p, "לו", "לה")} להימנע מפעילות גופנית כלשהי?</h2><div className="chips" role="radiogroup" aria-label="הנחיה להימנע מפעילות גופנית">{AVOID.map(([k, t]) => <button type="button" role="radio" className="chip" key={k} aria-checked={av === k} onClick={() => setAv(k)}>{t}</button>)}</div><p className="sm mut">{av && av !== "no" ? "פעילות גופנית לא תוצע עד שתבררי מה מתאים. הפנייה כבר מחכה לך ברשימה. " : ""}לא רושמים אבחנה.</p></div>
      <div className="step"><h2>נקודת ההתחלה</h2><p className="sm mut">אותן שאלות יחזרו בעוד שלושה חודשים, כדי לדעת מה השתנה.</p>{ASK.map((q, i) => <div key={q.id} className="col" style={{ gap: 8 }} role="radiogroup" aria-label={q.q}><b>{q.q}</b><div className="chips">{q.o.map((o, k) => <button type="button" key={o} role="radio" aria-checked={a[i] === k} className="chip" onClick={() => setA(a.map((x, j) => (j === i ? k : x)))}>{o}</button>)}</div></div>)}</div>
      <div className="step"><h2>איך ומתי נוח</h2><div className="chips" role="group" aria-label="ערוץ">{([["phone", "שיחת טלפון"], ["app", "אפליקציה"]] as const).map(([k, t]) => <button type="button" className="chip" key={k} aria-pressed={ch === k} onClick={() => setCh(k)}>{t}</button>)}</div>
        <div className="chips" role="group" aria-label="מתי נוח">{([["am", "בבוקר"], ["pm", "אחר הצהריים"]] as const).map(([k, t]) => <button type="button" className="chip" key={k} aria-pressed={when_ === k} onClick={() => setWhen(when_ === k ? null : k)}>{t}</button>)}</div>
        <button type="button" role="checkbox" aria-checked={ok} className="opt sq" onClick={() => setOk(!ok)}><i className="k">{ok && <Icon n="Check" s={14} />}</i><b>{say(p, "הסכים", "הסכימה")} להצטרף ושהמידע יישמר</b><span>הוסבר מי רואה מה, ושאפשר לצאת בכל רגע.</span></button>
        <div className="row wrap"><Btn v="main" big disabled={left.length > 0} onClick={() => act({ t: "welcome", pid: p.id, goals: g, barriers: bs, a: a as number[], channel: ch, avoid: av !== "no", ...(when_ ? { prefs: { when: when_ } } : {}) })}>לשמור ולבחור שירות ראשון</Btn>{left.length > 0 && <span className="sm mut" role="status">חסר: {left.join(", ")}</span>}</div>
      </div>
    </section>
  );
}

/** מה כדאי לדעת לפני השיחה. כל שורה נגזרת מהנתונים, לא מטקסט שנכתב מראש. */
function facts(w: World, p: Person, it: Item | null) {
  const out: [string, string][] = [];
  const e = it?.eid ? p.enr.find((x) => x.id === it.eid) : active(p).filter((x) => trailing(x, p.handled) >= 2)[0];
  for (const b of p.barriers) if (b.solved === undefined && b.since >= w.day - 3 && b.since > p.joined) out.push(["MessageCircle", `${say(p, "אמר", "אמרה")} ${rel(b.since, w.day)}: "${BARRIERS[b.id].self}"`]);
  if (e) {
    const s = svcOf(w, e.svc);
    const n = trailing(e, p.handled);
    if (it?.r !== "missed" && n >= 2) out.push(["CalendarX", `${n} מפגשים ברצף בלי הגעה ל${tpl(s).short}`]);
    const good = active(p).find((x) => x.id !== e.id && x.att.length >= 3 && x.att.slice(-6).filter((a) => a[1] === "came").length / x.att.slice(-6).length >= 0.65);
    if (good) { const y = good.att.slice(-6); out.push(["TrendingUp", `ל${tpl(svcOf(w, good.svc)).short} ${say(p, "הגיע", "הגיעה")} ${y.filter((a) => a[1] === "came").length} מתוך ${y.length} הפעמים האחרונות. הקושי כנראה בשירות, לא בכוחות.`]); }
    else if (active(p).length > 1) out.push(["TrendingDown", "ההגעה ירדה גם בשירותים אחרים. כדאי לשאול על המצב הכללי."]);
    const b = hits(p, s, e).filter((x) => x !== "digital");
    if (b.length && !out.some((o) => o[0] === "MessageCircle")) out.push(["CircleAlert", `קושי ידוע שפוגש את השירות: ${b.map((x) => BARRIERS[x].about).join(", ")}`]);
    if (n >= 3) out.push(["Clock", `אחרי ${5} מפגשים בלי הגעה המקום בקבוצה משתחרר`]);
  }
  for (const x of active(p)) { const f = x.fb?.at(-1); if (f && f[1] === 0 && f[0] >= w.day - 14) out.push(["Frown", `אחרי ${tpl(svcOf(w, x.svc)).short} ${say(p, "אמר", "אמרה")} שלא היה טוב`]); }
  if (p.limit?.st === "no") out.push(["ShieldCheck", "סוכם לא להציע פעילות גופנית"]);
  const wt = p.enr.find((x) => x.status === "wait");
  if (wt) out.push(["Hourglass", `${say(p, "מחכה", "מחכה")} ${w.day - wt.start} ימים ל${tpl(svcOf(w, wt.svc)).short}`]);
  if (!out.length && it) out.push(["Info", it.why]);
  out.push(["Phone", `שיחה אחרונה ${ago(w.day - p.lastContact)}. חשוב ${say(p, "לו", "לה")}: ${p.goals.slice(0, 2).map((g) => GOALS[g].about).join(", ")}`]);
  return out.slice(0, 4);
}
function opener(p: Person, it: Item | null, w: World): string {
  const n = `שלום ${p.first}, מדברת ${w.comps.find((c) => c.id === myComp())?.name ?? "המלווה"}.`;
  const b = p.barriers.find((x) => x.solved === undefined && x.since >= w.day - 3 && x.since > p.joined);
  if (b) return `${n} ראיתי מה שכתבת לי, תודה שסיפרת. מתי זה התחיל?`;
  if (!it) return `${n} רציתי לשמוע מה שלומך.`;
  const e = it.eid ? p.enr.find((x) => x.id === it.eid) : undefined;
  const t = e ? tpl(svcOf(w, e.svc)).short : "";
  return { hospital: `${n} שמעתי שהיית בבית חולים. מה שלומך היום?`, callback: `${n} ביקשת שאתקשר. איך אפשר לעזור?`, new: `${n} אני המלווה שלך בסל האישי. יש לך כמה דקות להכיר?`, booked: `${n} קבענו לדבר היום. מתאים לך עכשיו?`, safe: `${n} אמרת לי שביקשו ממך להימנע מפעילות מסוימת. אפשר שנברר יחד מה כן מתאים?`, closed: `${n} ${p.lost ? T[p.lost.tpl]!.short : "השירות"} נסגר, ואני רוצה למצוא לך משהו טוב במקום. מה הכי חסר לך?`, missed: `${n} לא ראיתי אותך ב${t} בזמן האחרון. מה שלומך?`, inactive: `${n} מזמן לא שמעתי ממך. איך עוברים הימים?`, first: `${n} איך היה לך השבוע? מה היה עושה לך יום טוב?`, risk: `${n} ראיתי שנרשמת ל${t}, איזה יופי. יש משהו שמדאיג לפני הפעם הראשונה?`, offer: `${n} שלחתי לך הצעה באפליקציה. ראית אותה?`, low: `${n} נשארו לך נקודות החודש. מה היית רוצה לעשות יותר?`, measure: `${n} יש לי שש שאלות קצרות, כדי לראות יחד מה השתנה.`, level3: `${n} שלושה חודשים אנחנו יחד. מה עבד, ומה כדאי לשנות?`, review: `${n} רציתי לחשוב יחד מה יתאים לך יותר. מה היה חסר עד עכשיו?`, meal: `${n} הארוחות החמות מסתיימות בקרוב. איך הולך עם הבישול והאוכל בבית?`, back: `${n} עברו שלושה חודשים מאז שעצרנו. מתאים לך לחזור?`, wake: `${n} שמתי לב שהגעת פחות בזמן האחרון. מה שלומך?`, regress: `${n} איך הולך בזמן האחרון? ראיתי שהקצב השתנה.`, stage: `${n} איך מרגיש לך השבוע שבנית?`, half: `${n} חצי שנה אנחנו יחד. מה השתנה מאז שהתחלנו?`, routine: `${n} רציתי לשמוע מה שלומך.` }[it.r];
}

/** לקבוע שיחה או ביקור. ביום שנקבע האדם חוזר לראש הרשימה */
function Book({ w, p, big }: { w: World; p: Person; big?: boolean }) {
  const [o, setO] = useState(false);
  const [k, setK] = useState<"call" | "visit">("call");
  const days: number[] = [];
  for (let d = w.day + 1; days.length < 6; d++) if (wd(d) < 5) days.push(d);
  return (
    <>
      <Btn big={big} icon="CalendarPlus" onClick={() => setO(true)}>{p.visit && p.visit.day > w.day ? `נקבע ל-${dm(p.visit.day)}` : "לקבוע מועד"}</Btn>
      {o && <Sheet title="מתי?" onClose={() => setO(false)}><div className="col" style={{ gap: 16 }}>
        <div className="chips" role="radiogroup" aria-label="סוג הקשר">{([["call", "שיחה"], ["visit", "ביקור בית"]] as const).map(([v, t]) => <button type="button" role="radio" className="chip" key={v} aria-checked={k === v} onClick={() => setK(v)}>{t}</button>)}</div>
        <div className="big-chips">{days.map((d) => <Btn key={d} big onClick={() => { act({ t: "book", pid: p.id, day: d, k }); setO(false); }}>{DOW[wd(d)]}, {dm(d)}</Btn>)}</div>
        <p className="sm mut">{p.first} {say(p, "יחזור", "תחזור")} לראש הרשימה שלך ביום הזה. אשפוז או בקשת עזרה יופיעו גם קודם.</p>
      </div></Sheet>}
    </>
  );
}

function Call({ w, p, it, idea, close, done }: { w: World; p: Person; it: Item | null; idea?: Idea; close: () => void; done: (t: string) => void }) {
  const e = it?.eid ? p.enr.find((x) => x.id === it.eid) : active(p).find((x) => trailing(x, p.handled) >= 2);
  const fresh = p.barriers.filter((b) => b.solved === undefined && b.since >= w.day - 3 && b.since > p.joined).map((b) => b.id);
  const [note, setNote] = useState("");
  const [man, setMan] = useState<Partial<Record<BarrierId, boolean>>>(Object.fromEntries([...fresh, ...(idea?.b ? [idea.b] : [])].map((b) => [b, true])));
  const auto = detect(note);
  const bs = BARRIER_IDS.filter((b) => man[b] ?? auto.includes(b));
  const found = useCalc((x) => options(x, person(x, p.id), e, bs), [bs.join(), p.id]);
  // ההצעה שנבחרה במסך נמצאת כאן גם כשהיא לא ברשימה הרגילה
  const opts = idea?.option.main && !found.some((o) => o.id === idea.option.id) ? [idea.option, ...found] : found;
  const [main, setMain] = useState<string | null>(idea?.option.main ? idea.option.id : null);
  const [aid, setAid] = useState<string[]>(idea && !idea.option.main ? [idea.option.id] : []);
  const chosen = opts.find((o) => o.id === main);
  const target = chosen?.s ?? (e ? svcOf(w, e.svc) : undefined);
  const helps = useCalc((x) => (target ? helpers(x, person(x, p.id), svcOf(x, target.id), bs) : []), [target?.id, bs.join()]);
  const aids = idea && !idea.option.main && !helps.some((o) => o.id === idea.option.id) ? [idea.option, ...helps] : helps;
  const pick = aids.filter((a) => aid.includes(a.id));
  const fixes: Fix[] = [...(chosen ? [chosen.fix] : []), ...pick.map((a) => a.fix)];
  const needsOk = chosen && chosen.fix.k !== "refer";
  const send = (consent: "app" | "voice") => {
    act({ t: "talk", pid: p.id, note: note.trim(), barriers: bs, fixes, consent });
    done(!fixes.length ? "השיחה נרשמה, בלי שינוי בסל" : needsOk ? (consent === "app" ? `ההצעה נשלחה ל${p.first}` : `${tpl(chosen!.s!).name} בסל של ${p.first}`) : "השיחה והפעולות נרשמו");
  };
  return (
    <section className="card" aria-label="תיעוד שיחה">
      <div className="step">
        <h2>מה {say(p, "אמר", "אמרה")}?</h2>
        <label><span className="sr">מה נאמר בשיחה</span><textarea value={note} onChange={(x) => setNote(x.target.value)} placeholder={`במילים ${say(p, "שלו", "שלה")}. למשל: כמעט החלקתי במדרגות, אני מפחד ליפול`} autoFocus /></label>
        <div>
          <p className="sm mut" style={{ marginBottom: 8 }} role="status">{auto.length ? "זוהה מהטקסט. לתקן אם צריך:" : "מה מקשה:"}</p>
          <div className="chips" role="group" aria-label="מה מקשה">
            {BARRIER_IDS.map((b) => <button type="button" key={b} className="chip" aria-pressed={bs.includes(b)} onClick={() => { setMan({ ...man, [b]: !bs.includes(b) }); setMain(null); }}>{bs.includes(b) && <Icon n="Check" s={16} />}{BARRIERS[b].about}</button>)}
          </div>
        </div>
      </div>
      <div className="step">
        <h2>מה מציעים</h2>
        {opts.length ? (
          <div className="col" style={{ gap: 8 }} role="radiogroup" aria-label="פתרון">
            {opts.map((o) => (
              <button type="button" key={o.id} role="radio" aria-checked={main === o.id} className="opt" onClick={() => { setMain(main === o.id ? null : o.id); setAid([]); }}>
                <i className="k">{main === o.id && <Icon n="Check" s={14} />}</i><b>{o.title}</b>
                <span>{o.sub}{o.proof && <><br /><em className="pf" style={{ fontStyle: "normal" }}>{o.proof}</em></>}</span>
              </button>
            ))}
          </div>
        ) : <p className="mut">{bs.length ? "אין בשכונה חלופה פנויה שמתאימה לקושי הזה. אפשר לרשום מה ביקש, למטה, והמטה יראה את הביקוש." : "כשיודעים מה מקשה, מופיעים כאן פתרונות שקיימים בשכונה ונכנסים לסל."}</p>}
        {aids.length > 0 && target && (
          <>
            <p className="sm mut">מה יעזור להגיע ל{tpl(target).short}</p>
            <div className="col" style={{ gap: 8 }}>
              {aids.map((a) => (
                <button type="button" key={a.id} role="checkbox" aria-checked={aid.includes(a.id)} className="opt sq" onClick={() => setAid(aid.includes(a.id) ? aid.filter((x) => x !== a.id) : [...aid.filter((x) => !(a.id[0] === "b" && x[0] === "b") && !(a.id[0] === "b" && x === "esc") && !(a.id === "esc" && x[0] === "b")), a.id])}>
                  <i className="k">{aid.includes(a.id) && <Icon n="Check" s={14} />}</i><b>{a.title}</b><span>{a.sub}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="step">
        {chosen?.s && <Effect w={w} p={p} e={chosen.fix.k === "swap" ? e : undefined} add={chosen.s.id} />}
        <div className="row wrap">
          {needsOk ? (
            <>
              {p.channel === "app" && <Btn v="main" big icon="Send" onClick={() => send("app")}>לשלוח לאישור של {p.first}</Btn>}
              <Btn v={p.channel === "app" ? "line" : "main"} big icon="Check" onClick={() => send("voice")}>{say(p, "אישר", "אישרה")} בשיחה</Btn>
            </>
          ) : <Btn v="main" big onClick={() => send("voice")} disabled={!note.trim() && !bs.length && !fixes.length}>לשמור את השיחה</Btn>}
          <Btn v="quiet" onClick={close}>לסגור בלי לשמור</Btn>
        </div>
      </div>
    </section>
  );
}
function Effect({ w, p, e, add }: { w: World; p: Person; e?: Enrollment; add: string }) {
  const s = svcOf(w, add);
  const wa = wallet(w, p);
  const month = active(p).filter((x) => x.id !== e?.id).reduce((a, x) => a + (tpl(svcOf(w, x.svc)).kind === "product" ? 0 : perMonth(svcOf(w, x.svc))), 0);
  const prod = tpl(s).kind === "product";
  return <p className="sm mut">{prod ? `${ptsOf(s)} נקודות חד פעמיות. פנויות ${wa.free}.` : `חודש מלא אחרי השינוי: ${month + perMonth(s)} מתוך ${WALLET} נקודות. נכנס לסל.`}</p>;
}

function Basket({ w, p }: { w: World; p: Person }) {
  const wa = wallet(w, p);
  const xs = p.enr.filter((e) => e.status !== "ended");
  return (
    <section className="card pad col">
      <div className="row sp wrap"><h2>הסל</h2><span className="num">{wa.free} פנויות מתוך {wa.total}</span></div>
      <Meter {...wa} />
      <p className="sm mut">{MONTHS[date(w.day).getUTCMonth()]}: נוצלו {wa.used}, שמורות {wa.held}</p>
      {xs.length ? (
        <ul className="bk">
          {xs.map((e) => {
            const s = svcOf(w, e.svc); const t = tpl(s); const n = e.status === "active" && t.kind !== "product" ? nextOf(w, e) : undefined;
            return (
              <li key={e.id}>
                <span><b>{t.name}</b> <span className="sm mut">{e.status === "active" ? (e.order !== undefined ? `הוזמן ${rel(e.order, w.day)}, עוד לא סופק` : t.kind === "product" ? "סופק" : `${when(s)}${n !== undefined ? `. הבא ${rel(n, w.day)}` : ""}`) : e.status === "wait" ? `בהמתנה ${w.day - e.start} ימים` : "מחכה לאישור"}</span>{(e.buddy || e.reminder) && <span className="sm mut" style={{ display: "block" }}>{[e.buddy && `ביחד עם: ${e.buddy}`, e.reminder && "תזכורת קולית"].filter(Boolean).join(". ")}</span>}{e.sel && <span className="whyl">{whyFor(p, e.sel, e.status)}</span>}</span>
                {e.status === "active" && t.kind !== "product" ? <span className="dots" role="img" aria-label={`מפגשים אחרונים: ${e.att.slice(-8).map((a) => KIND[a[1]]).join(", ") || "עוד לא היו"}`}>{e.att.slice(-8).map((a) => <i key={a[0]} className={a[1]} title={`${dm(a[0])}: ${KIND[a[1]]}`} />)}</span> : <span />}
                <span className="num sm">{t.kind === "product" ? "" : `${perMonth(s)} בחודש`}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="mut">עוד אין שירותים בסל.</p>}
      <p className="sm mut row wrap dots" style={{ gap: 14 }}><span className="row" style={{ gap: 5 }}><i className="came" />הגעה</span><span className="row" style={{ gap: 5 }}><i className="missed" />אי הגעה</span><span className="row" style={{ gap: 5 }}><i className="cancelled" />ביטול מראש</span></p>
    </section>
  );
}

const NO = [...Object.values(NOPE).map((x) => x.about), "כבר ניסינו"];
function Recs({ w, p }: { w: World; p: Person }) {
  const ms = useCalc((x) => recommend(x, person(x, p.id), 3), [p.id]);
  const miss = missingIn(w, p.nb);
  return (
    <section className="card pad col">
      <div><h2>מתאים ל{p.first}</h2><p className="sm mut">{[p.prefs?.when && (p.prefs.when === "am" ? "מעדיפים בוקר" : "מעדיפים אחר הצהריים"), p.prefs?.small && "קבוצה קטנה", p.lang !== "עברית" && p.lang].filter(Boolean).map((x) => `${x}. `).join("")}ההחלטה שלך ושל {p.first}, לא של המערכת.</p></div>
      {ms.length ? <ul className="bk">{ms.map((m) => <Rec key={m.s.id} w={w} p={p} m={m} />)}</ul> : <p className="mut">אין כרגע שירות נוסף שמתאים ונכנס לסל.</p>}
      <Other w={w} p={p} not={ms.map((m) => m.s.id)} />
      {miss.length > 0 && (
        <details>
          <summary className="lnk" style={{ cursor: "pointer" }}>{say(p, "ביקש", "ביקשה")} משהו שאין בשכונה?</summary>
          <div className="chips" style={{ marginTop: 8 }}>{miss.map((t) => <button type="button" className="chip" key={t.key} onClick={() => act({ t: "asked", pid: p.id, tpl: t.key })}>{t.name}</button>)}</div>
          <p className="sm mut" style={{ marginTop: 8 }}>הבקשה נספרת במטה בלי שם.</p>
        </details>
      )}
    </section>
  );
}
/** המלווה בוחרת משהו שלא הומלץ. הסיבה חובה ונשמרת, וגבולות הבטיחות והסל לא נעקפים */
function Other({ w, p, not }: { w: World; p: Person; not: string[] }) {
  const [o, setO] = useState(false);
  const [id, setId] = useState("");
  const [why, setWhy] = useState<OverId | null>(null);
  const xs = useCalc((x) => (o ? others(x, person(x, p.id), not).map((m) => ({ m, k: !m.block ? 0 : swaps(x, person(x, p.id), m.s).length ? 1 : m.block.code === "full" ? 2 : 3 })).sort((a, b) => a.k - b.k).map((v) => v.m) : []), [o, p.id, not.join()]);
  const m = xs.find((x) => x.s.id === id);
  const full_ = m?.block?.code === "full";
  const outs = useCalc((x) => { const q = person(x, p.id); return m && m.block && !full_ ? swaps(x, q, svcOf(x, m.s.id)) : []; }, [id, p.id, o]);
  const [out, setOut] = useState("");
  const rid = outs.find((e) => e.id === out)?.id ?? (outs.length === 1 ? outs[0]!.id : undefined);
  const stop = m?.block && !full_ && !outs.length ? m.block.text : "";
  const send = () => {
    if (p.channel === "app" && !full_) act({ t: "propose", pid: p.id, svc: id, over: why!, ...(rid ? { eid: rid } : {}) });
    else if (rid) act({ t: "swap", pid: p.id, eid: rid, svc: id, role: "companion", over: why! });
    else act({ t: "enroll", pid: p.id, svc: id, role: "companion", over: why! });
    setO(false); setId(""); setWhy(null); setOut("");
  };
  return (
    <>
      <div><Btn icon="Search" onClick={() => setO(true)}>לבחור שירות אחר</Btn></div>
      {o && (
        <Sheet title="לבחור שירות אחר" onClose={() => setO(false)} foot={<><Btn v="main" big wide disabled={!m || !why || !!stop || (outs.length > 0 && !rid)} onClick={send}>{full_ ? "להכניס להמתנה" : p.channel === "app" ? `להציע ל${p.first}` : `${say(p, "אישר", "אישרה")} בטלפון`}</Btn>{stop && <span role="status" className="sm mut">אי אפשר: {stop}</span>}</>}>
          <div className="col">
            {m && <div className="col" style={{ gap: 8 }}><b>למה דווקא זה?</b><div className="chips" role="radiogroup" aria-label="למה דווקא זה">{OVERS.map((k) => <button type="button" role="radio" key={k} className="chip" aria-checked={why === k} onClick={() => setWhy(k)}>{OVER[k]}</button>)}</div><p className="sm mut">הסיבה נשמרת בתיק. במטה רואים רק כמה פעמים זה קרה, ואם זה החזיק.</p></div>}
            {outs.length > 0 && <div className="col" style={{ gap: 8 }}><b>במקום מה? הסל מלא</b><div className="chips" role="radiogroup" aria-label="במקום מה">{outs.map((e) => <button type="button" role="radio" key={e.id} className="chip" aria-checked={rid === e.id} onClick={() => setOut(e.id)}>{tpl(svcOf(w, e.svc)).short}</button>)}</div></div>}
            <div className="col" role="radiogroup" aria-label="שירותים בשכונה" style={{ gap: 8 }}>{xs.filter((x) => !m || x === m).map((x) => <button type="button" role="radio" key={x.s.id} aria-checked={id === x.s.id} className="opt" onClick={() => setId(id === x.s.id ? "" : x.s.id)}><i className="k">{id === x.s.id && <Icon n="Check" s={14} />}</i><b>{tpl(x.s).name}</b><span>{x.s.hour ? when(x.s) : "ביקור אחד"}. {x.block ? x.block.text : x.layers[2]!.text}.</span></button>)}</div>
          </div>
        </Sheet>
      )}
    </>
  );
}
function Rec({ w, p, m }: { w: World; p: Person; m: Match }) {
  const [o, setO] = useState<"" | "why" | "no">("");
  const t = tpl(m.s);
  return (
    <li style={{ gridTemplateColumns: "1fr" }}>
      <div className="row wrap sp">
        <span className="grow" style={{ minWidth: 200 }}><b>{t.name}</b> <CatTag c={t.cat} /><br /><span className="sm mut">{m.s.hour ? when(m.s) : "ביקור אחד"}. {m.layers[2]!.text}.{m.block ? ` ${m.block.text}.` : ""}</span></span>
        <span className="row">
          <Btn v="quiet" aria-expanded={o === "why"} onClick={() => setO(o === "why" ? "" : "why")}>למה זה</Btn>
          <Btn v="quiet" aria-expanded={o === "no"} onClick={() => setO(o === "no" ? "" : "no")}>להוריד</Btn>
          {m.block ? <Btn onClick={() => act({ t: "enroll", pid: p.id, svc: m.s.id, role: "companion" })}>להמתנה</Btn>
            : p.channel === "app" ? <Btn onClick={() => act({ t: "propose", pid: p.id, svc: m.s.id })}>להציע</Btn>
            : <Btn onClick={() => act({ t: "enroll", pid: p.id, svc: m.s.id, role: "companion" })}>{say(p, "אישר", "אישרה")} בטלפון</Btn>}
        </span>
      </div>
      {o === "why" && <ul className="lay" style={{ padding: "8px 0" }}>{m.layers.map((l) => <li key={l.id}><span>{l.name}</span><span className="bar"><i style={{ width: `${l.score * 100}%` }} /></span><span className="num mut">{Math.round(l.weight)}%</span><small>{l.text}</small></li>)}</ul>}
      {o === "no" && <div className="chips" style={{ padding: "8px 0" }} role="group" aria-label="סיבה">{NO.map((x) => <button type="button" className="chip" key={x} onClick={() => act({ t: "dismiss", pid: p.id, tpl: t.key, why: x })}>{x}</button>)}</div>}
    </li>
  );
}

/** אותן שש שאלות בכניסה, אחרי שלושה חודשים ואחת לשנה, לצד מה שהשתנה */
function Measures({ w, p }: { w: World; p: Person }) {
  const [ed, setEd] = useState(false);
  const [a, setA] = useState<(number | null)[]>(ASK.map(() => null));
  const f = p.meas[0];
  const l = p.meas.length > 1 ? p.meas[p.meas.length - 1] : undefined;
  const [sat, setSat] = useState<number | null>(null);
  const nx = nextMeasure(p) ?? w.day;
  const due = w.day >= nx;
  const left = a.filter((x) => x === null).length + (f && sat === null ? 1 : 0);
  return (
    <section className="card pad col">
      <div className="row sp wrap">
        <div><h2>מה השתנה</h2><p className="sm mut">{f ? `שש שאלות: בכניסה, אחרי שלושה חודשים ואחת לשנה. ${due ? "הגיע הזמן למדידה הבאה." : `הבאה: ${dm(nx)}.`}` : "עוד אין מדידת כניסה."}</p></div>
        <Btn v={due ? "main" : "line"} onClick={() => { setA(ASK.map(() => null)); setSat(null); setEd(true); }}>{f ? "מדידה חוזרת" : "למדוד עכשיו"}</Btn>
      </div>
      {f && (
        <table className="tb">
          <caption className="sr">תשובות בכניסה ובמדידה האחרונה</caption>
          <thead><tr><th>מה מודדים</th><th>בכניסה, {dm(f.day)}</th><th>{l ? `עכשיו, ${dm(l.day)}` : "עכשיו"}</th></tr></thead>
          <tbody>{ASK.map((q, i) => { const d = l ? l.a[i]! - f.a[i]! : 0; return (
            <tr key={q.id}><th scope="row" style={{ color: "var(--ink)" }}>{q.name}</th><td>{q.o[f.a[i]!]}</td>
              <td>{l ? <span className="row" style={{ gap: 6 }}>{q.o[l.a[i]!]}{d !== 0 && <Tag tone={d > 0 ? "green" : "red"}>{d > 0 ? "השתפר" : "ירד"}</Tag>}</span> : <span className="mut">עוד לא נמדד</span>}</td></tr>); })}</tbody>
        </table>
      )}
      {ed && (
        <Sheet title={f ? "מדידה חוזרת" : "מדידת כניסה"} onClose={() => setEd(false)} foot={<Btn v="main" big wide disabled={left > 0} onClick={() => { act({ t: "measure", pid: p.id, a: a as number[], ...(sat !== null ? { sat } : {}) }); setEd(false); }}>{left ? (left === 1 ? "נשארה שאלה אחת" : `נשארו ${left} שאלות`) : "לשמור מדידה"}</Btn>}>
          <div className="col" style={{ gap: 20 }}>
            {ASK.map((q, i) => (
              <div key={q.id} className="col" style={{ gap: 8 }} role="radiogroup" aria-label={q.q}>
                <b>{q.q}</b>
                <div className="chips">{q.o.map((o, k) => <button type="button" key={o} role="radio" aria-checked={a[i] === k} className="chip" onClick={() => setA(a.map((x, j) => (j === i ? k : x)))}>{o}</button>)}</div>
              </div>
            ))}
            {f && <div className="col" style={{ gap: 8 }} role="radiogroup" aria-label={SAT.q}><b>{SAT.q}</b><div className="chips">{SAT.o.map((o, k) => <button type="button" key={o} role="radio" aria-checked={sat === k} className="chip" onClick={() => setSat(k)}>{o}</button>)}</div></div>}
          </div>
        </Sheet>
      )}
    </section>
  );
}

function Life({ w, p }: { w: World; p: Person }) {
  const [all, setAll] = useState(false);
  const rows: { day: number; who: string; text: string }[] = w.log.filter((l) => l.pid === p.id).map((l) => ({ day: l.day, who: l.who, text: l.text }));
  rows.push({ day: p.joined, who: "מערכת", text: `הצטרפות לתוכנית. חשוב ${say(p, "לו", "לה")}: ${p.goals.map((g) => GOALS[g].about).join(", ")}` });
  for (const e of p.enr) {
    const s = svcOf(w, e.svc);
    if (e.start < 0) rows.push({ day: e.start, who: w.comps.find((c) => c.id === p.comp)?.name ?? "מלווה", text: `${e.status === "wait" ? "המתנה" : "הרשמה"} ל${tpl(s).name}` });
    if (e.end !== undefined && e.end < 0) rows.push({ day: e.end, who: "מערכת", text: `סיום ${tpl(s).name}: ${e.why}` });
    for (const [d, k] of e.att) if (d < 0 && d > -21 && k !== "cancelled" && tpl(s).kind !== "product") rows.push({ day: d, who: s.provider, text: `${KIND[k]}: ${tpl(s).short}` });
  }
  const xs = rows.map((r, i) => ({ ...r, i })).sort((a, b) => b.day - a.day || b.i - a.i);
  const o = open(p);
  return (
    <section className="card pad col">
      <div className="row sp"><h2>מה קרה עד היום</h2><span className="sm mut">{came(p, monthStart(w.day), w.day + 1)} הגעות החודש</span></div>
      {o.length > 0 && <p className="sm">קשיים פתוחים: {o.map((b) => BARRIERS[b].about).join(", ")}</p>}
      <ol className="tl">{xs.slice(0, all ? 60 : 7).map((r) => <li key={r.i}><time>{r.day > w.day - 2 ? rel(r.day, w.day) : dm(r.day)}</time><span>{r.text} <span className="mut sm">{r.who}</span></span></li>)}</ol>
      {xs.length > 7 && <Btn v="quiet" onClick={() => setAll(!all)}>{all ? "פחות" : `כל הרישומים (${xs.length})`}</Btn>}
    </section>
  );
}
