import { languages } from "@sal-ishi/engine/languages";
import { net } from "../link";
import { useEffect, useMemo, useRef, useState } from "react";
import { active, came, extraOf, full, nextOf, open, person, perMonth, ptsOf, recorded, sessions, svcOf, tpl, trailing, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, BARRIER_IDS, GOALS, GOAL_IDS } from "@sal-ishi/engine/data";
import { swaps, toAsk } from "@sal-ishi/engine/fit";
import { ranked, recommend, type Match } from "@sal-ishi/engine/match";
import { whyMine } from "@sal-ishi/engine/reason";
import type { BarrierId, Enrollment, GoalId, Person, Service, World } from "@sal-ishi/engine/types";
import { ago, date, dm, DOW, MONTHS, monthEnd, monthStart, rel, wd } from "@sal-ishi/engine/util";
import { act, useWorld } from "../store";
import { Btn, Icon, imgOf, Meter } from "../ui/kit";
import { Cancel, Change, daysText, Detail, Why } from "./Sheets";
import { LANGS, Lang, useT, type LangId } from "./text";

type Tab = "today" | "find" | "basket" | "me";
export type Open = { k: "svc"; id: string; rec?: boolean } | { k: "cancel"; eid: string; day: number } | { k: "change"; eid: string; from: "offer" | "leave" | "felt"; day?: number } | { k: "why"; eid: string } | null;
export interface P {
  w: World;
  p: Person;
}
type Set = (o: Open) => void;
type Done = (t: string) => void;
export const compName = (w: World, p: Person) => w.comps.find((c) => c.id === p.comp)?.name ?? "המלווה";

export function Citizen({ pid }: { pid: string }) {
  const w = useWorld();
  const p = person(w, pid) as Person | undefined;
  const [lang, setLang] = useState<LangId>("he");
  return (
    <Lang.Provider value={lang}>
      {p ? <Home w={w} p={p} lang={lang} setLang={setLang} /> : <div className="cz"><div className="scroll"><div className="in"><section className="ask"><h1>ההשתתפות בתוכנית הסתיימה</h1><p>המידע שלך נשמר לפי הכללים ולא מוצג יותר לאיש בצוות. לשאלות אפשר לפנות לרכז השכונה.</p></section></div></div></div>}
    </Lang.Provider>
  );
}
/** השפות שמותר להציג. בגרסת הקישור כולן, כטיוטה */
const shown = () => net.langs ?? languages(true);
function Home({ w, p, lang, setLang }: P & { lang: LangId; setLang: (l: LangId) => void }) {
  const x = useT();
  const [tab, setTab] = useState<Tab>("today");
  const [o, setO] = useState<Open>(null);
  const [z, setZ] = useState(1);
  const [ok, setOk] = useState("");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollTo(0, 0); }, [tab]);
  useEffect(() => setOk(""), [tab, w.day]);
  const tabs: [Tab, string, string][] = [["today", "היום", "Sun"], ["find", "למצוא", "Search"], ["basket", "הסל שלי", "ShoppingBasket"], ["me", "אני", "User"]];
  const done: Done = (t) => {
    setO(null);
    setOk(t);
    top.current?.scrollTo(0, 0);
  };
  const close = () => setO(null);
  const L = LANGS[lang];
  return (
    <div className="cz" style={{ "--z": z } as React.CSSProperties} dir={L.dir} lang={L.code}>
      <div className="scroll" ref={top} tabIndex={0} role="region" aria-label={x("הסל האישי של {n}", { n: p.first })}>
        <div className="in">
          {shown().some((k) => k.id === lang && k.draft) && <p className="draft">{x("תרגום בטיוטה. עוד לא נבדק בידי מתרגם.")}</p>}
          {ok && (
            <div className="done" role="status">
              <div className="row" style={{ alignItems: "flex-start" }}><Icon n="CircleCheck" s={24} /><b className="grow">{ok}</b></div>
            </div>
          )}
          {tab === "today" && <Today w={w} p={p} open={setO} go={setTab} done={done} />}
          {tab === "find" && <Find w={w} p={p} open={setO} />}
          {tab === "basket" && <Basket w={w} p={p} open={setO} />}
          {tab === "me" && <Me w={w} p={p} z={z} setZ={setZ} lang={lang} setLang={setLang} done={done} />}
        </div>
      </div>
      <nav aria-label={x("ניווט")}>
        {tabs.map(([id, name, ic]) => (
          <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon n={ic} s={24} />
            {x(name)}
          </button>
        ))}
      </nav>
      {o?.k === "svc" && <Detail w={w} p={p} s={svcOf(w, o.id)} rec={o.rec} close={close} done={done} />}
      {o?.k === "cancel" && <Cancel w={w} p={p} eid={o.eid} day={o.day} close={close} done={done} />}
      {o?.k === "change" && <Change w={w} p={p} eid={o.eid} from={o.from} day={o.day} close={close} done={done} />}
      {o?.k === "why" && <Why w={w} p={p} close={close} done={done} />}
    </div>
  );
}

function upcoming(w: World, p: Person, days = 7) {
  const out: { d: number; e: Enrollment; s: Service }[] = [];
  for (const e of active(p)) {
    const s = svcOf(w, e.svc);
    for (const d of sessions(s, Math.max(w.day, e.start), w.day + days)) if (!recorded(e, d)) out.push({ d, e, s });
  }
  return out.sort((a, b) => a.d - b.d || a.s.hour.localeCompare(b.s.hour));
}
function speak(t: string, code: string) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = code;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch {
    /* אין הקראה במכשיר */
  }
}

function Today({ w, p, open: set, go, done }: P & { open: Set; go: (t: Tab) => void; done: Done }) {
  const x = useT();
  const [all, setAll] = useState(false);
  const up = upcoming(w, p);
  const nx = up[0] ?? active(p).map((e) => ({ e, s: svcOf(w, e.svc), d: nextOf(w, e) ?? 1e9 })).filter((v) => v.d < 1e9).sort((a, b) => a.d - b.d)[0];
  const offers = p.enr.filter((e) => e.status === "proposed");
  const comp = compName(w, p);
  const missed = active(p).find((e) => trailing(e, p.handled) >= 2);
  const said = open(p).some((b) => b !== "digital");
  const rec = useMemo(() => recommend(w, p, 1)[0], [w.day, p.enr.length, Object.keys(p.dismissed).length, p.goals.join(), open(p).join(), p.limit?.st, JSON.stringify(p.prefs)]);
  const wa = wallet(w, p);
  const d = date(w.day);
  const ask = !offers.length && !missed ? toAsk(w, p) : null;
  // המפעיל ביטל מפגש שעוד לא היה
  const off = active(p).flatMap((e) => e.att.filter((a) => a[1] === "provider" && a[0] >= w.day && a[0] < w.day + 7).map((a) => ({ e, d: a[0], s: svcOf(w, e.svc) })));
  const help = p.callback === undefined;
  const text = [
    x("שלום {n}. היום יום {d}.", { n: p.first, d: x(DOW[wd(w.day)]!) }),
    offers[0] ? x("יש לך הצעה מ{c}: {s}.", { c: comp, s: x(tpl(svcOf(w, offers[0].svc)).name) }) : "",
    nx ? x("הפעילות הבאה: {s}, {d} בשעה {h}.", { s: x(tpl(nx.s).name), d: x(rel(nx.d, w.day)), h: nx.s.hour }) : "",
    x("נשארו לך {n} נקודות החודש", { n: wa.free }) + ".",
  ].join(" ");
  const rest = up.slice(1);
  return (
    <>
      <div className="row sp">
        <div>
          <h1>{x("שלום, {n}", { n: p.first })}</h1>
          <p className="mut">{x("יום {d}, {n} ב{m}", { d: x(DOW[wd(w.day)]!), n: d.getUTCDate(), m: x(MONTHS[d.getUTCMonth()]!) })}</p>
        </div>
        <Btn icon="Volume2" onClick={() => speak(text, x("he-IL"))} aria-label={x("להקריא את המסך")}>{x("להקריא")}</Btn>
      </div>
      {offers.map((e) => <Offer key={e.id} w={w} p={p} e={e} open={set} done={done} />)}
      {off.map((v) => (
        <section key={v.e.id + v.d} className="help" role="status"><Icon n="CalendarX" s={26} /><div><b>{x("{s} {d} בוטל", { s: x(tpl(v.s).name), d: x(rel(v.d, w.day)) })}</b><p className="sm">{x("המפעיל ביטל. הנקודות נשארו אצלך, והמקום שלך נשמר.")}</p></div></section>
      ))}
      {!offers.length && missed && p.callback === undefined && !said && (
        <section className="ask">
          <h2>{x("לא ראינו אותך ב{s}", { s: x(tpl(svcOf(w, missed.svc)).short) })}</h2>
          <p>{x("קורה. אפשר לומר לנו מה מקשה, ונחפש יחד משהו שמתאים.")}</p>
          <Btn v="main" big wide onClick={() => set({ k: "why", eid: missed.id })}>{x("לספר מה קרה")}</Btn>
        </section>
      )}
      {!help && (
        <section className="help" role="status">
          <Icon n="PhoneCall" s={26} />
          <div>
            <b>{x("{c} תתקשר אליך", { c: comp })}</b>
            <p className="sm">{x("עד סוף יום העבודה הבא.")} {open(p).filter((b) => b !== "digital").map((b) => x("אמרת: {b}.", { b: x(BARRIERS[b].self) })).join(" ")}</p>
          </div>
        </section>
      )}
      {nx ? (
        <section className="next" aria-label={x("הפעילות הבאה")}>
          <img src={imgOf(tpl(nx.s))} alt="" />
          <div className="b">
            <div>
              <div className="when">{x("{d} ב-{h}", { d: x(rel(nx.d, w.day)), h: nx.s.hour })}</div>
              <div className="what">{x(tpl(nx.s).name)}</div>
            </div>
            <div className="ln"><Icon n="MapPin" /><span>{x(nx.s.place)}{nx.s.walk ? `, ${x("{n} דקות הליכה", { n: nx.s.walk })}` : ""}</span></div>
            {nx.e.buddy && <div className="ln"><Icon n="Users" /><span>{x("הולכים יחד: {n}", { n: nx.e.buddy })}</span></div>}
            {nx.e.reminder && <div className="ln"><Icon n="Phone" /><span>{x("נתקשר להזכיר בערב לפני")}</span></div>}
            <Btn v="quiet" onClick={() => set({ k: "cancel", eid: nx.e.id, day: nx.d })}>{x("לא אוכל להגיע")}</Btn>
          </div>
        </section>
      ) : (
        <section className="ask">
          <h2>{x("עוד אין פעילות השבוע")}</h2>
          <p>{x("אפשר להתחיל מדבר אחד קטן.")}</p>
          <Btn v="main" big wide onClick={() => go("find")}>{x("למצוא פעילות")}</Btn>
        </section>
      )}
      {ask && (
        <section className="felt" aria-label={x("איך היה?")}>
          <h2>{x("איך היה ב{s} {d}?", { s: x(tpl(svcOf(w, ask.e.svc)).short), d: x(rel(ask.day, w.day)) })}</h2>
          <div className="three">
            {([[2, "Smile", "טוב"], [1, "Meh", "בסדר"], [0, "Frown", "לא טוב"]] as const).map(([v, ic, n]) => (
              <button type="button" key={v} onClick={() => { if (v) { act({ t: "felt", pid: p.id, eid: ask.e.id, day: ask.day, v }); done(x("תודה. זה עוזר לנו להתאים.")); } else set({ k: "change", eid: ask.e.id, from: "felt", day: ask.day }); }}><Icon n={ic} s={30} />{x(n)}</button>
            ))}
          </div>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2>{x("השבוע שלך")}</h2>
          <ul className="wk">
            {rest.slice(0, all ? 20 : 3).map((v) => (
              <li key={v.e.id + v.d}>
                <span className="d">{v.d - w.day < 2 ? x(rel(v.d, w.day)) : x(DOW[wd(v.d)]!)}<small className="num">{v.s.hour}</small></span>
                <span><b>{x(tpl(v.s).name)}</b><br /><span className="sm mut">{x(v.s.place)}</span></span>
                <Btn v="quiet" onClick={() => set({ k: "cancel", eid: v.e.id, day: v.d })} aria-label={`${x("לא אגיע")}: ${x(tpl(v.s).name)}, ${x(rel(v.d, w.day))}`}>{x("לא אגיע")}</Btn>
              </li>
            ))}
          </ul>
          {rest.length > 3 && <Btn v="quiet" wide aria-expanded={all} onClick={() => setAll(!all)}>{all ? x("פחות") : x("עוד {n} השבוע", { n: rest.length - 3 })}</Btn>}
        </section>
      )}
      <button type="button" className="svc pts" onClick={() => go("basket")}>
        <span className="row sp"><b>{x("נשארו לך {n} נקודות החודש", { n: wa.free })}</b><Icon n={x("ChevronLeft")} /></span>
        <Meter {...wa} />
      </button>
      {rec && !offers.length && !ask && help && (
        <section className="col">
          <h2>{x("אולי יעניין אותך")}</h2>
          <SvcCard p={p} m={rec} onClick={() => set({ k: "svc", id: rec.s.id, rec: true })} />
        </section>
      )}
      {help && (
        <section className="help">
          <Icon n="Phone" s={26} />
          <div className="grow"><b>{x("{c}, המלווה שלך", { c: comp })}</b><p className="sm">{x("דיברתם {d}", { d: x(ago(w.day - p.lastContact)) })}</p></div>
          <Btn onClick={() => { act({ t: "callback", pid: p.id }); done(x("ביקשנו מ{c} להתקשר אליך עד מחר.", { c: comp })); }}>{x("שתתקשר אליי")}</Btn>
        </section>
      )}
    </>
  );
}

function Offer({ w, p, e, open: set, done }: P & { e: Enrollment; open: Set; done: Done }) {
  const x = useT();
  const s = svcOf(w, e.svc);
  const t = tpl(s);
  const old = p.enr.find((v) => v.id === e.replaces);
  const comp = compName(w, p);
  const more = extraOf(p, s);
  const f = s.hour ? sessions(s, w.day + 1, w.day + 9)[0] : undefined;
  return (
    <section className="offer" aria-label={`${x("הצעה")}: ${x(t.name)}`}>
      <div className="h"><Icon n="MessageCircle" />{e.by === "state" ? x("התפנה מקום בשבילך") : x("הצעה מ{c}", { c: comp })}</div>
      <img src={imgOf(t)} alt="" />
      <div className="b">
        <div><h2>{x(t.name)}</h2>{e.sel && <p className="whyl">{x.b(whyMine(e.sel, comp, "proposed"))}</p>}</div>
        <ul className="facts">
          <li><Icon n="Clock" /><span>{daysText(x, s)}{old ? `. ${x("במקום {s}", { s: x(tpl(svcOf(w, old.svc)).name) })}` : ""}</span></li>
          <li><Icon n="MapPin" /><span>{x(s.place)}{s.walk ? `, ${x("{n} דקות הליכה", { n: s.walk })}` : ""}</span></li>
          {e.buddy && <li><Icon n="Users" /><span>{x("הולכים יחד: {n}", { n: e.buddy })}</span></li>}
          {e.reminder && <li><Icon n="Phone" /><span>{x("נתקשר להזכיר בערב לפני")}</span></li>}
          <li><Icon n="ShoppingBasket" /><span>{t.kind === "product" ? x("{n} נקודות, פעם אחת", { n: ptsOf(s) }) : x("{n} נקודות בחודש", { n: perMonth(s) })}{more > 0 ? `. ${x("ועוד {n} ₪ מכיסך", { n: more })}` : `. ${x("בלי תשלום מכיסך")}`}</span></li>
        </ul>
        <Btn v="ok" big wide icon="Check" onClick={() => { act({ t: "answer", pid: p.id, eid: e.id, yes: true }); done(f !== undefined ? x("נרשמת ל{s}. מתחילים {d} ב-{h}.", { s: x(t.name), d: x(rel(f, w.day)), h: s.hour }) : x("הזמנו {s}. ייצרו איתך קשר לתיאום.", { s: x(t.name) })); }}>{x("מתאים לי")}</Btn>
        <Btn big wide onClick={() => set({ k: "change", eid: e.id, from: "offer" })}>{x("לא מתאים לי")}</Btn>
      </div>
    </section>
  );
}

export function SvcCard({ p, m, swap, onClick }: { p: Person; m: Match; swap?: boolean; onClick: () => void }) {
  const x = useT();
  const t = tpl(m.s);
  return (
    <button type="button" className="svc" onClick={onClick}>
      <img src={imgOf(t)} alt="" />
      <span className="t">
        <b>{x(t.name)}</b>
        <span className="sm mut">{daysText(x, m.s)}</span>
        <span className="why">{x.b(m.why)}</span>
        {m.block && <span className="sm mut">{swap ? x("אפשר במקום משהו שבסל") : m.block.code === "full" ? x("מלא עכשיו, אפשר לחכות לתור") : x.b(m.block.text)}</span>}
      </span>
    </button>
  );
}

function Find({ w, p, open: set }: P & { open: Set }) {
  const x = useT();
  const [g, setG] = useState<GoalId | "">("");
  const [n, setN] = useState(5);
  const [more, setMore] = useState(false);
  // קודם פעילות שאפשר להתחיל, אחר כך פעילות במקום משהו שבסל, מוצרים, תור, ובסוף מה שלא אפשרי
  const last = (m: Match) => (m.block ? (swaps(w, p, m.s).length ? 1 : m.block.code === "full" ? 3 : 4) : tpl(m.s).kind === "product" ? 2 : 0);
  const all = useMemo(() => ranked(w, p).filter((m, i, a) => a.findIndex((v) => v.s.tpl === m.s.tpl) === i).map((m) => ({ m, k: last(m) })).sort((a, b) => a.k - b.k).map((v) => ({ ...v.m, swap: v.k === 1 })), [w.day, w.seq, p.enr.length, p.goals.join(), open(p).join(), p.limit?.st, JSON.stringify(p.prefs), Object.keys(p.dismissed).length]);
  const xs = all.filter((m) => !g || tpl(m.s).goals.includes(g));
  const chips = more ? [...p.goals, ...GOAL_IDS.filter((v) => !p.goals.includes(v))] : p.goals;
  const comp = compName(w, p);
  return (
    <>
      <div><h1>{x("מה בא לך לעשות?")}</h1><p className="mut">{x("רק מה שקיים בשכונה ומתאים לך")}</p></div>
      <div className="chips" role="group" aria-label={x("סינון לפי מה שחשוב")}>
        <button type="button" className="chip" aria-pressed={!g} onClick={() => setG("")}>{x("הכול")}</button>
        {chips.map((v) => (
          <button type="button" className="chip" key={v} aria-pressed={g === v} onClick={() => { setG(v); setN(5); }}><Icon n={GOALS[v].icon} s={18} />{x(GOALS[v].self)}</button>
        ))}
        {!more && <button type="button" className="chip" aria-expanded={false} onClick={() => setMore(true)}>{x("עוד")}</button>}
      </div>
      <p className="sr" role="status">{x("{n} פעילויות", { n: xs.length })}</p>
      {(p.limit?.st === "ask" || p.limit?.st === "no") && <section className="help"><Icon n="ShieldCheck" s={26} /><p>{p.limit.st === "ask" ? x("פעילות גופנית לא מוצגת עד ש{c} תברר מה מתאים לך.", { c: comp }) : x("כמו שסיכמת עם {c}, פעילות גופנית לא מוצגת כאן.", { c: comp })}</p></section>}
      {xs.length ? (
        <ul className="col">{xs.slice(0, n).map((m) => <li key={m.s.id}><SvcCard p={p} m={m} swap={m.swap} onClick={() => set({ k: "svc", id: m.s.id })} /></li>)}</ul>
      ) : (
        <section className="ask">
          <h2>{x("כל מה שיש כאן כבר בסל שלך")}</h2>
          <p>{x("{c} יכולה לבדוק מה עוד אפשר.", { c: comp })}</p>
          {p.callback === undefined && <Btn v="main" big wide onClick={() => act({ t: "callback", pid: p.id })}>{x("שתתקשר אליי")}</Btn>}
        </section>
      )}
      {xs.length > n && <Btn big wide onClick={() => setN(99)}>{x("להראות עוד {n}", { n: xs.length - n })}</Btn>}
    </>
  );
}

const THANKS = { led: "הובלת פעילות", org: "ארגנת מפגש", cook: "בישלת לחברים", vol: "עזרת לאחרים" };
function Basket({ w, p, open: set }: P & { open: Set }) {
  const x = useT();
  const wa = wallet(w, p);
  const comp = compName(w, p);
  const on = active(p).filter((e) => tpl(svcOf(w, e.svc)).kind !== "product");
  const orders = active(p).filter((e) => e.order !== undefined);
  const wait = p.enr.filter((e) => e.status === "wait");
  const led = p.led.filter((l) => l[0] >= monthStart(w.day)).slice().reverse();
  const name = (id: string) => { const e = p.enr.find((v) => v.id === id); return e ? tpl(svcOf(w, e.svc)).name : "פעילות"; };
  // כמה פעמים יצאו מהבית: ארבעת השבועות הראשונים מול האחרונים
  const a0 = came(p, p.joined, p.joined + 28), a1 = came(p, w.day - 28, w.day);
  return (
    <>
      <h1>{x("הסל שלי")}</h1>
      <section className="purse">
        <p><span className="n num">{wa.free}</span> {x("נקודות פנויות מתוך {n}", { n: wa.total })}</p>
        <Meter {...wa} />
        <p className="sm mut">{x("השתמשת ב-{u}. שמורות למפגשים: {h}. ב-{d} הסל מתמלא מחדש.", { u: wa.used, h: wa.held, d: dm(monthEnd(w.day)) })}</p>
        <details className="what"><summary>{x("מה זו נקודה?")}</summary><p>{x("נקודה אחת היא שקל אחד שהתוכנית משלמת בשבילך. זה לא כסף מהכיס שלך. אם צריך להוסיף מהכיס, זה כתוב בשקלים לפני ההרשמה.")}</p></details>
        {(p.bonus ?? []).filter((b) => b[0] >= monthStart(w.day)).map((b, i) => <p key={i} className="row"><Icon n="HandHeart" /><span><b>{x("{n} נקודות נוספו.", { n: b[1] })}</b> {x(`תודה ש${THANKS[b[2]]}.`)}</span></p>)}
      </section>
      <section>
        <h2>{x("מה יש בסל")}</h2>
        {on.length ? (
          <ul className="wk mine">
            {on.map((e) => { const s = svcOf(w, e.svc); return (
              <li key={e.id}>
                <span><b>{x(tpl(s).name)}</b><br /><span className="sm mut">{daysText(x, s)}. {x("{n} נקודות בחודש", { n: perMonth(s) })}</span>{e.sel && <span className="whyl">{x.b(whyMine(e.sel, comp))}</span>}</span>
                <Btn v="quiet" onClick={() => set({ k: "change", eid: e.id, from: "leave" })} aria-label={`${x("לשנות")}: ${x(tpl(s).name)}`}>{x("לשנות")}</Btn>
              </li>); })}
          </ul>
        ) : <p className="mut">{x("עוד אין פעילות בסל.")}</p>}
      </section>
      {orders.length > 0 && (
        <section>
          <h2>{x("בדרך אליך")}</h2>
          <ul className="wk mine">{orders.map((e) => { const s = svcOf(w, e.svc); return <li key={e.id}><span><b>{x(tpl(s).name)}</b><br /><span className="sm mut">{x("הוזמן {d}. {n} נקודות שמורות, ויירדו רק אחרי שתקבל.", { d: x(rel(e.order!, w.day)), n: ptsOf(s) })}</span></span><Btn v="quiet" onClick={() => act({ t: "leave", pid: p.id, eid: e.id, role: "citizen" })} aria-label={`${x("לבטל")}: ${x(tpl(s).name)}`}>{x("לבטל")}</Btn></li>; })}</ul>
        </section>
      )}
      {wait.length > 0 && (
        <section>
          <h2>{x("מחכים לתור")}</h2>
          <ul className="wk mine">
            {wait.map((e) => (
              <li key={e.id}>
                <span><b>{x(tpl(svcOf(w, e.svc)).name)}</b><br /><span className="sm mut">{x("בתור {n} ימים. לא יורדות נקודות בזמן שמחכים.", { n: w.day - e.start })}</span></span>
                <Btn v="quiet" onClick={() => set({ k: "change", eid: e.id, from: "leave" })} aria-label={`${x("לצאת")}: ${x(tpl(svcOf(w, e.svc)).name)}`}>{x("לצאת")}</Btn>
              </li>
            ))}
          </ul>
        </section>
      )}
      {w.day - p.joined >= 56 && a1 > 0 && <section className="grew"><p>{x("בחודש הראשון שלך בתוכנית")}<b className="num">{x("{n} מפגשים", { n: a0 })}</b></p><p>{x("בארבעת השבועות האחרונים")}<b className="num">{x("{n} מפגשים", { n: a1 })}</b></p></section>}
      <details className="more">
        <summary>{x("על מה ירדו נקודות ב{m}", { m: x(MONTHS[date(w.day).getUTCMonth()]!) })}</summary>
        {led.length ? <ul className="led">{led.map((l, i) => <li key={i}><span>{x(name(l[2]))}<br /><span className="sm mut">{x(DOW[wd(l[0])]!)}, {dm(l[0])}</span></span><b className="num">{l[1]}</b></li>)}</ul> : <p className="mut">{x("עוד לא ירדו נקודות החודש.")}</p>}
      </details>
    </>
  );
}

/** בחירה אחת מתוך כמה, בשורה */
function Seg<V extends string>({ label, v, xs, set }: { label: string; v: V; xs: [V, string][]; set: (v: V) => void }) {
  return <section className="col" style={{ gap: 8 }}><h2>{label}</h2><div className="seg" role="radiogroup" aria-label={label}>{xs.map(([k, n]) => <button type="button" key={k} role="radio" aria-checked={v === k} onClick={() => set(k)}>{n}</button>)}</div></section>;
}
function Me({ w, p, z, setZ, lang, setLang, done }: P & { z: number; setZ: (n: number) => void; lang: LangId; setLang: (l: LangId) => void; done: Done }) {
  const x = useT();
  const [ap, setAp] = useState("");
  const [told, setTold] = useState(false);
  const [ed, setEd] = useState(!p.goals.length);
  const [gs, setGs] = useState(p.goals);
  const [bs, setBs] = useState<BarrierId[]>(open(p));
  const key = `${p.goals.join()}|${open(p).join()}`;
  useEffect(() => { setGs(p.goals); setBs(open(p)); }, [key]);
  const dirty = gs.join() !== p.goals.join() || [...bs].sort().join() !== [...open(p)].sort().join();
  const log = w.log.filter((l) => l.pid === p.id && l.role !== "citizen" && l.role !== "system").slice(-6).reverse();
  const pr = p.prefs ?? {};
  const comp = compName(w, p);
  const save = (n: typeof pr) => act({ t: "prefs", pid: p.id, prefs: n, role: "citizen" });
  return (
    <>
      <h1>{lang === "he" ? full(p) : x(p.first)}</h1>
      <Seg label={x("גודל האותיות")} v={String(z)} xs={[["1", x("רגיל")], ["1.15", x("גדול")], ["1.3", x("גדול מאוד")]]} set={(v) => setZ(+v)} />
      {shown().length > 1 && <Seg label={x("שפה")} v={lang} xs={shown().map((k) => [k.id, LANGS[k.id].name])} set={(v) => setLang(v as LangId)} />}
      <section className="col">
        <div className="row sp"><h2>{x("מה חשוב לך")}</h2>{!ed && <Btn v="quiet" onClick={() => setEd(true)} aria-label={x("לשנות מה חשוב ומה מקשה")}>{x("לשנות")}</Btn>}</div>
        {!ed ? (
          <>
            <ol className="sum">{p.goals.map((g) => <li key={g}><Icon n={GOALS[g].icon} />{x(GOALS[g].self)}</li>)}</ol>
            {open(p).length > 0 && <p className="mut">{x("מה מקשה")}: {open(p).map((b) => x(BARRIERS[b].self)).join(", ")}</p>}
          </>
        ) : (
          <>
            <p className="sm mut">{x("עד שלושה. הראשון חשוב ביותר.")}</p>
            <div className="big-chips">
              {GOAL_IDS.map((g) => { const i = gs.indexOf(g); return (
                <button type="button" key={g} className="chip" aria-pressed={i >= 0} onClick={() => setGs(i >= 0 ? gs.filter((v) => v !== g) : [...gs, g].slice(-3))}><Icon n={GOALS[g].icon} />{x(GOALS[g].self)}{i >= 0 && <b className="num" style={{ marginInlineStart: "auto" }}>{i + 1}</b>}</button>); })}
            </div>
            <h2>{x("מה מקשה עליך")}</h2>
            <div className="big-chips">
              {BARRIER_IDS.map((b) => <button type="button" key={b} className="chip" aria-pressed={bs.includes(b)} onClick={() => setBs(bs.includes(b) ? bs.filter((v) => v !== b) : [...bs, b])}>{x(BARRIERS[b].self)}</button>)}
            </div>
            <Btn v="main" big wide disabled={!gs.length} onClick={() => { if (dirty) act({ t: "goals", pid: p.id, goals: gs, barriers: bs, role: "citizen" }); setEd(false); if (dirty) done(x("עודכן. ההצעות שלך השתנו בהתאם.")); }}>{x("לשמור")}</Btn>
          </>
        )}
      </section>
      <Seg label={x("מתי נוח לך")} v={pr.when ?? "any"} xs={[["am", x("בבוקר")], ["pm", x("אחר הצהריים")], ["any", x("לא משנה")]]} set={(v) => save({ ...(pr.small ? { small: true } : {}), ...(v !== "any" ? { when: v as "am" } : {}) })} />
      <Seg label={x("עם כמה אנשים")} v={pr.small ? "small" : "any"} xs={[["small", x("קבוצה קטנה")], ["any", x("לא משנה")]]} set={(v) => save({ ...(pr.when ? { when: pr.when } : {}), ...(v === "small" ? { small: true } : {}) })} />
      {p.family && (
        <section className="row sp">
          <div className="grow"><h2>{x(p.family.name)}, {x(p.family.rel)}</h2><p className="sm mut">{p.family.on ? x("יכולה להירשם ולבטל בשמך. לא רואה מה סיפרת על קשיים.") : x("לא רואה ולא עושה דבר בשמך.")}</p></div>
          <button type="button" role="switch" className="sw" aria-checked={p.family.on} aria-label={`${x("הרשאה")}: ${p.family.name}`} onClick={() => act({ t: "family", pid: p.id, on: !p.family!.on })} />
        </section>
      )}
      <details className="more">
        <summary>{x("לא מסכימים עם החלטה?")}</summary>
        {told ? <p role="status">{x("הפנייה נשלחה לוועדה. התשובה תגיע דרך {c}.", { c: comp })}</p> : <div className="col">
          <label className="col" style={{ gap: 6 }}><span>{x("אפשר לבקש שוועדת הסל תבדוק שוב, למשל אם לא אושרה הנחה או שירות.")}</span><textarea value={ap} onChange={(e) => setAp(e.target.value)} placeholder={x("מה ביקשת, ולמה זה חשוב")} /></label>
          <Btn big wide disabled={!ap.trim()} onClick={() => { act({ t: "appeal", pid: p.id, why: ap.trim(), role: "citizen" }); setTold(true); }}>{x("לשלוח לוועדה")}</Btn>
        </div>}
      </details>
      <details className="more">
        <summary>{x("מי ראה ומה נרשם עליי")}</summary>
        <ul className="led" lang="he">{log.map((l, i) => <li key={i}><span>{l.kind === "view" ? `${l.who} צפתה בתיק` : l.text}<br /><span className="sm mut">{l.who}, {rel(l.day, w.day)}</span></span></li>)}</ul>
      </details>
    </>
  );
}
