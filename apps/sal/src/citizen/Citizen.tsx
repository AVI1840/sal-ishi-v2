import { languages } from "@sal-ishi/engine/languages";
import { net } from "../link";
import { useEffect, useRef, useState } from "react";
import { go } from "../nav";
import { Market, Week } from "./Views";
import { active, came, extraOf, full, nextOf, open, person, perMonth, ptsOf, recorded, sessions, svcOf, tpl, trailing, wallet } from "@sal-ishi/engine/core";
import { BARRIERS, BARRIER_IDS, GOALS, GOAL_IDS } from "@sal-ishi/engine/data";
import { toAsk } from "@sal-ishi/engine/fit";
import type { Filter } from "@sal-ishi/engine/find";
import { whyMine } from "@sal-ishi/engine/reason";
import type { BarrierId, Enrollment, GoalId, Person, Service, World } from "@sal-ishi/engine/types";
import { ago, date, dm, DOW, MONTHS, monthEnd, monthStart, rel, wd } from "@sal-ishi/engine/util";
import { act, useWorld } from "../store";
import { Btn, Icon, imgOf, Meter } from "../ui/kit";
import { Cancel, Change, daysText, Detail, Why } from "./Sheets";
import { LANGS, Lang, useT, type LangId } from "./text";

type Tab = "main" | "basket" | "me";
type View = "choose" | "week";
export type Open = { k: "svc"; id: string; rec?: boolean } | { k: "cancel"; eid: string; day: number } | { k: "change"; eid: string; from: "offer" | "leave" | "felt"; day?: number } | { k: "why"; eid: string } | null;
export interface P {
  w: World;
  p: Person;
}
type Set_ = (o: Open) => void;
type Done = (t: string) => void;
export const compName = (w: World, p: Person) => w.comps.find((c) => c.id === p.comp)?.name ?? "המלווה";

export function Citizen({ pid, view }: { pid: string; view: string }) {
  const w = useWorld();
  const p = person(w, pid) as Person | undefined;
  const [lang, setLang] = useState<LangId>("he");
  return (
    <Lang.Provider value={lang}>
      {p ? <Home w={w} p={p} view={view === "week" ? "week" : "choose"} lang={lang} setLang={setLang} /> : <div className="cz"><div className="scroll"><div className="in"><section className="ask"><h1>ההשתתפות בתוכנית הסתיימה</h1><p>המידע שלך נשמר לפי הכללים ולא מוצג יותר לאיש בצוות. לשאלות אפשר לפנות לרכז השכונה.</p></section></div></div></div>}
    </Lang.Provider>
  );
}
/** השפות שמותר להציג. בגרסת הקישור כולן, כטיוטה */
const shown = () => net.langs ?? languages(true);
function Home({ w, p, view, lang, setLang }: P & { view: View; lang: LangId; setLang: (l: LangId) => void }) {
  const x = useT();
  const [tab, setTab] = useState<Tab>("main");
  const [o, setO] = useState<Open>(null);
  const [z, setZ] = useState(1);
  const [ok, setOk] = useState("");
  const [f, setF] = useState<Filter>({});
  // מה היה בסל לפני הבחירה, כדי להדגיש בשבוע את מה שנוסף
  const [before, setBefore] = useState<Set<string> | null>(null);
  const fresh = before ? p.enr.find((e) => !before.has(e.id) && e.status === "active" && tpl(svcOf(w, e.svc)).kind !== "product") : undefined;
  const mark = () => setBefore(new Set(p.enr.map((e) => e.id)));
  const top = useRef<HTMLDivElement>(null);
  const show = (v: View) => go(v === "week" ? "citizen-week" : "citizen");
  useEffect(() => { top.current?.scrollTo(0, 0); }, [tab]);
  useEffect(() => setOk(""), [w.day]);
  useEffect(() => { if (fresh) { setTab("main"); setF({}); show("week"); } }, [fresh?.id]);
  const tabs: [Tab, string, string][] = [["main", "ראשי", "House"], ["basket", "הסל שלי", "ShoppingBasket"], ["me", "אני", "User"]];
  const open: Set_ = (v) => { if (v) mark(); setO(v); };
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
        <div className={tab === "main" ? "in wide" : "in"}>
          {shown().some((k) => k.id === lang && k.draft) && <p className="draft">{x("תרגום בטיוטה. עוד לא נבדק בידי מתרגם.")}</p>}
          {ok && (
            <div className="done" role="status">
              <div className="row" style={{ alignItems: "flex-start" }}><Icon n="CircleCheck" s={24} /><b className="grow">{ok}</b></div>
            </div>
          )}
          {tab === "main" && <Main w={w} p={p} view={view} show={(v) => { setBefore(null); show(v); }} f={f} setF={setF} fresh={fresh} open={open} mark={mark} go={setTab} done={done} />}
          {tab === "basket" && <Basket w={w} p={p} open={open} />}
          {tab === "me" && <Me w={w} p={p} z={z} setZ={setZ} lang={lang} setLang={setLang} done={done} />}
        </div>
      </div>
      <nav aria-label={x("ניווט")}>
        {tabs.map(([id, name, ic]) => (
          <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => { setOk(""); setTab(id); }}>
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

const VIEWS: [View, string, string][] = [["choose", "לבחור", "Search"], ["week", "השבוע שלי", "CalendarDays"]];
/** המתג בין שתי התצוגות, כלשוניות: חצים במקלדת, והבחירה נשמרת בכתובת */
function Switch({ view, show }: { view: View; show: (v: View) => void }) {
  const x = useT();
  return (
    <div className="switch" role="tablist" aria-label={x("תצוגה")} onKeyDown={(e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const next: View = e.key === "Home" ? "choose" : e.key === "End" ? "week" : view === "choose" ? "week" : "choose";
      show(next);
      (e.currentTarget.querySelector(`#tab-${next}`) as HTMLElement).focus();
    }}>
      {VIEWS.map(([v, name, ic]) => <button type="button" role="tab" id={`tab-${v}`} key={v} aria-selected={view === v} aria-controls="panel" tabIndex={view === v ? 0 : -1} onClick={() => show(v)}><Icon n={ic} s={22} />{x(name)}</button>)}
    </div>
  );
}
/** הנקודות כטבעת: נוצל, שמור, ובמרכז מה שפנוי */
function Ring({ used, held, free, total }: { used: number; held: number; free: number; total: number }) {
  const x = useT();
  const a = (used / total) * 360;
  return (
    <span className="ring" role="img" aria-label={x("נשארו {n} נקודות מתוך {t}", { n: free, t: total })} style={{ background: `conic-gradient(var(--navy) 0 ${a}deg, #8FB0D3 0 ${a + (held / total) * 360}deg, #E4E7EB 0)` }}>
      <span><b className="num">{free}</b></span>
    </span>
  );
}

function Main({ w, p, view, show, f, setF, fresh, open: set, mark, go: tabTo, done }: P & { view: View; show: (v: View) => void; f: Filter; setF: (f: Filter) => void; fresh?: Enrollment; open: Set_; mark: () => void; go: (t: Tab) => void; done: Done }) {
  const x = useT();
  const up = upcoming(w, p);
  const nx = up[0] ?? active(p).map((e) => ({ e, s: svcOf(w, e.svc), d: nextOf(w, e) ?? 1e9 })).filter((v) => v.d < 1e9).sort((a, b) => a.d - b.d)[0];
  const offers = p.enr.filter((e) => e.status === "proposed");
  const comp = compName(w, p);
  const missed = active(p).find((e) => trailing(e, p.handled) >= 2);
  const said = open(p).some((b) => b !== "digital");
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
  const felt = ask ? (
        <section className="felt" aria-label={x("איך היה?")}>
          <h2>{x("איך היה ב{s} {d}?", { s: x(tpl(svcOf(w, ask.e.svc)).short), d: x(rel(ask.day, w.day)) })}</h2>
          <div className="three">
            {([[2, "Smile", "טוב"], [1, "Meh", "בסדר"], [0, "Frown", "לא טוב"]] as const).map(([v, ic, n]) => (
              <button type="button" key={v} onClick={() => { if (v) { act({ t: "felt", pid: p.id, eid: ask.e.id, day: ask.day, v }); done(x("תודה. זה עוזר לנו להתאים.")); } else set({ k: "change", eid: ask.e.id, from: "felt", day: ask.day }); }}><Icon n={ic} s={30} />{x(n)}</button>
            ))}
          </div>
        </section>
      ) : null;
  const choose = (day: number) => { setF(day < 0 ? {} : { day }); show("choose"); requestAnimationFrame(() => document.getElementById("want")?.scrollIntoView()); };
  return (
    <>
      <div className="row sp wrap head">
        <div>
          <h1>{x("שלום, {n}", { n: p.first })}</h1>
          <p className="mut">{x("יום {d}, {n} ב{m}", { d: x(DOW[wd(w.day)]!), n: d.getUTCDate(), m: x(MONTHS[d.getUTCMonth()]!) })}</p>
        </div>
        {/* במסך צר, כשהחיפוש נמצא הרבה למטה: קפיצה אליו כבר מהכניסה */}
        <Btn v="main" big wide icon="Search" className="jump" onClick={() => choose(-1)}>{x("לבחור פעילות")}</Btn>
        <div className="row wrap">
          <Btn icon="Volume2" onClick={() => speak(text, x("he-IL"))} aria-label={x("להקריא את המסך")}>{x("להקריא")}</Btn>
          {help && <Btn icon="Phone" onClick={() => { act({ t: "callback", pid: p.id }); done(x("ביקשנו מ{c} להתקשר אליך עד מחר.", { c: comp })); }} title={`${x("{c}, המלווה שלך", { c: comp })}. ${x("דיברתם {d}", { d: x(ago(w.day - p.lastContact)) })}`}>{x("שתתקשר אליי")}</Btn>}
        </div>
      </div>
      {offers.map((e) => <Offer key={e.id} w={w} p={p} e={e} open={set} mark={mark} done={done} />)}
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
      <div className="glance">
        {nx ? (
          <section className="next" aria-label={x("הפעילות הבאה")}>
            <img src={imgOf(tpl(nx.s))} alt="" />
            <div className="b">
              <div className="when">{x("{d} ב-{h}", { d: x(rel(nx.d, w.day)), h: nx.s.hour })}</div>
              <div className="what">{x(tpl(nx.s).name)}</div>
              <div className="ln"><Icon n="MapPin" /><span>{x(nx.s.place)}{nx.s.walk ? `, ${x("{n} דקות הליכה", { n: nx.s.walk })}` : ""}</span></div>
              {nx.e.buddy && <div className="ln"><Icon n="Users" /><span>{x("הולכים יחד: {n}", { n: nx.e.buddy })}</span></div>}
              {nx.e.reminder && <div className="ln"><Icon n="Phone" /><span>{x("נתקשר להזכיר בערב לפני")}</span></div>}
            </div>
            <Btn v="quiet" onClick={() => set({ k: "cancel", eid: nx.e.id, day: nx.d })}>{x("לא אוכל להגיע")}</Btn>
          </section>
        ) : (
          <section className="ask">
            <h2>{x("עוד אין פעילות השבוע")}</h2>
            <p>{x("אפשר להתחיל מדבר אחד קטן.")}</p>
            {view === "week" && <Btn v="main" big wide onClick={() => show("choose")}>{x("למצוא פעילות")}</Btn>}
          </section>
        )}
        <button type="button" className="points" onClick={() => tabTo("basket")}>
          <Ring {...wa} />
          <span><b>{x("נשארו לך {n} נקודות החודש", { n: wa.free })}</b><small>{x("לפרטי הסל")}</small></span>
        </button>
      </div>
      <Switch view={view} show={show} />
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${view}`} className="panel">
        {view === "week" ? <><Week w={w} p={p} fresh={fresh} open={set} choose={choose} />{felt}</> : <Market w={w} p={p} f={f} set={setF} open={set} comp={comp} under={felt} />}
      </div>
    </>
  );
}

function Offer({ w, p, e, open: set, mark, done }: P & { e: Enrollment; open: Set_; mark: () => void; done: Done }) {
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
        <Btn v="ok" big wide icon="Check" onClick={() => { mark(); act({ t: "answer", pid: p.id, eid: e.id, yes: true }); done(f !== undefined ? x("נרשמת ל{s}. מתחילים {d} ב-{h}.", { s: x(t.name), d: x(rel(f, w.day)), h: s.hour }) : x("הזמנו {s}. ייצרו איתך קשר לתיאום.", { s: x(t.name) })); }}>{x("מתאים לי")}</Btn>
        <Btn big wide onClick={() => set({ k: "change", eid: e.id, from: "offer" })}>{x("לא מתאים לי")}</Btn>
      </div>
    </section>
  );
}

const THANKS = { led: "הובלת פעילות", org: "ארגנת מפגש", cook: "בישלת לחברים", vol: "עזרת לאחרים" };
function Basket({ w, p, open: set }: P & { open: Set_ }) {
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
