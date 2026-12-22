import { useEffect, useMemo, useRef, useState } from "react";
import { active, check, costNow, extraOf, full, nextOf, open, person, perMonth, ptsOf, recorded, say, sessions, svcOf, tpl, trailing, wallet } from "../engine/core";
import { BARRIERS, BARRIER_IDS, GOALS, GOAL_IDS } from "../engine/data";
import { match, ranked, recommend, type Match } from "../engine/match";
import { lateFee } from "../engine/sim";
import type { BarrierId, Enrollment, GoalId, Person, Service, World } from "../engine/types";
import { ago, date, dm, DOW, MONTHS, monthEnd, monthStart, rel, wd } from "../engine/util";
import { act, useWorld } from "../store";
import { Btn, Icon, imgOf, Meter, Sheet } from "../ui/kit";

type Tab = "today" | "find" | "basket" | "me";
type Open = { k: "svc"; id: string } | { k: "cancel"; eid: string; day: number } | { k: "leave"; eid: string } | { k: "why"; eid: string } | null;
const times = (n: number) => ["", "פעם אחת", "פעמיים", "שלוש פעמים", "ארבע פעמים", "חמש פעמים"][n] ?? `${n} פעמים`;
const daysText = (s: Service) => (s.hour ? `${s.days.length > 1 ? "ימי" : "יום"} ${s.days.map((d) => DOW[d]).join(" ו")}, ${s.hour}` : "ביקור אחד בבית");
const THANKS = { led: "הובלת פעילות", org: "ארגנת מפגש", cook: "בישלת לחברים", vol: "עזרת לאחרים" };
const compName = (w: World, p: Person) => w.comps.find((c) => c.id === p.comp)?.name ?? "המלווה";

export function Citizen({ pid }: { pid: string }) {
  const w = useWorld();
  const p = person(w, pid) as Person | undefined;
  return p ? <Home w={w} p={p} /> : <div className="cz"><div className="scroll"><div className="in"><section className="ask"><h1>ההשתתפות בתוכנית הסתיימה</h1><p>המידע שלך נשמר לפי הכללים ולא מוצג יותר לאיש בצוות. לשאלות אפשר לפנות לרכז השכונה.</p></section></div></div></div>;
}
function Home({ w, p }: P) {
  const [tab, setTab] = useState<Tab>("today");
  const [o, setO] = useState<Open>(null);
  const [z, setZ] = useState(1);
  const [ok, setOk] = useState("");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollTo(0, 0); }, [tab]);
  useEffect(() => setOk(""), [tab, w.day]);
  const tabs: [Tab, string, string][] = [["today", "היום", "Sun"], ["find", "למצוא", "Search"], ["basket", "הסל שלי", "ShoppingBasket"], ["me", "אני", "User"]];
  const wa = wallet(w, p);
  const done = (t: string) => {
    setO(null);
    setOk(t);
    top.current?.scrollTo(0, 0);
  };
  return (
    <div className="cz" style={{ "--z": z } as React.CSSProperties}>
      <div className="scroll" ref={top} tabIndex={0} role="region" aria-label={`האפליקציה של ${p.first}`}>
        <div className="in">
          {ok && (
            <div className="done" role="status">
              <div className="row" style={{ alignItems: "flex-start" }}><Icon n="CircleCheck" s={24} /><b className="grow">{ok}</b></div>
            </div>
          )}
          {tab === "today" && <Today w={w} p={p} open={setO} go={setTab} done={done} />}
          {tab === "find" && <Find w={w} p={p} open={setO} />}
          {tab === "basket" && <Basket w={w} p={p} open={setO} />}
          {tab === "me" && <Me w={w} p={p} z={z} setZ={setZ} done={done} />}
        </div>
      </div>
      <nav aria-label="ניווט אזרח">
        {tabs.map(([id, name, ic]) => (
          <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon n={ic} s={24} />
            {name}
          </button>
        ))}
      </nav>
      {o?.k === "svc" && <Detail w={w} p={p} s={svcOf(w, o.id)} free={wa.free} close={() => setO(null)} done={done} />}
      {o?.k === "cancel" && <Cancel w={w} p={p} eid={o.eid} day={o.day} close={() => setO(null)} done={done} />}
      {o?.k === "leave" && <Leave w={w} p={p} eid={o.eid} close={() => setO(null)} done={done} />}
      {o?.k === "why" && <Why w={w} p={p} close={() => setO(null)} done={done} />}
    </div>
  );
}
interface P {
  w: World;
  p: Person;
}

function upcoming(w: World, p: Person, days = 7) {
  const out: { d: number; e: Enrollment; s: Service }[] = [];
  for (const e of active(p)) {
    const s = svcOf(w, e.svc);
    for (const d of sessions(s, Math.max(w.day, e.start), w.day + days)) if (!recorded(e, d)) out.push({ d, e, s });
  }
  return out.sort((a, b) => a.d - b.d || a.s.hour.localeCompare(b.s.hour));
}
function speak(t: string) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "he-IL";
    u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch {
    /* אין הקראה במכשיר */
  }
}

function Today({ w, p, open: set, go, done }: P & { open: (o: Open) => void; go: (t: Tab) => void; done: (t: string) => void }) {
  const up = upcoming(w, p);
  const nx = up[0] ?? active(p).map((e) => ({ e, s: svcOf(w, e.svc), d: nextOf(w, e) ?? 1e9 })).filter((x) => x.d < 1e9).sort((a, b) => a.d - b.d)[0];
  const offers = p.enr.filter((e) => e.status === "proposed");
  const comp = compName(w, p);
  const missed = active(p).find((e) => trailing(e, p.handled) >= 2);
  const said = open(p).some((b) => b !== "digital");
  const rec = useMemo(() => recommend(w, p, 1)[0], [w.day, p.enr.length, Object.keys(p.dismissed).length, p.goals.join(), open(p).join()]);
  const wa = wallet(w, p);
  const d = date(w.day);
  const text = [
    `שלום ${p.first}. היום יום ${DOW[wd(w.day)]}.`,
    offers[0] ? `יש לך הצעה מ${comp}: ${tpl(svcOf(w, offers[0].svc)).name}.` : "",
    nx ? `הפעילות הבאה: ${tpl(nx.s).name}, ${rel(nx.d, w.day)} בשעה ${nx.s.hour}.` : "",
    `נשארו לך ${wa.free} נקודות פנויות.`,
  ].join(" ");
  return (
    <>
      <div className="row sp">
        <div>
          <h1>שלום, {p.first}</h1>
          <p className="mut">יום {DOW[wd(w.day)]}, {d.getUTCDate()} ב{MONTHS[d.getUTCMonth()]}</p>
        </div>
        <Btn icon="Volume2" onClick={() => speak(text)} aria-label="להקריא את המסך">להקריא</Btn>
      </div>
      {offers.map((e) => <Offer key={e.id} w={w} p={p} e={e} done={done} />)}
      {!offers.length && missed && p.callback === undefined && !said && (
        <section className="ask">
          <h2>לא ראינו אותך ב{tpl(svcOf(w, missed.svc)).short}</h2>
          <p>{times(trailing(missed, p.handled))} ברצף. קורה. אפשר לומר לנו מה מקשה, ונחפש יחד משהו שמתאים.</p>
          <Btn v="main" big wide onClick={() => set({ k: "why", eid: missed.id })}>לספר מה קרה</Btn>
        </section>
      )}
      {p.callback !== undefined && (
        <section className="help" role="status">
          <Icon n="PhoneCall" s={26} />
          <div>
            <b>{comp} תתקשר אליך</b>
            <p className="sm">{say(p, "ביקשת", "ביקשת")} {rel(p.callback, w.day)}. {open(p).filter((b) => b !== "digital").map((b) => `אמרת: ${BARRIERS[b].self}.`).join(" ")}</p>
          </div>
        </section>
      )}
      {nx ? (
        <section className="next" aria-label="הפעילות הבאה">
          <img src={imgOf(p.id, tpl(nx.s))} alt="" />
          <div className="b">
            <div>
              <div className="when">{rel(nx.d, w.day)} ב-{nx.s.hour}</div>
              <div style={{ fontSize: "1.15em" }}>{tpl(nx.s).name}</div>
            </div>
            <div className="ln"><Icon n="MapPin" /><span>{nx.s.place}{nx.s.walk ? `, ${nx.s.walk} דקות הליכה` : ""}</span></div>
            {nx.e.buddy && <div className="ln"><Icon n="Users" /><span>הולכים יחד: {nx.e.buddy}</span></div>}
            {nx.e.reminder && <div className="ln"><Icon n="Phone" /><span>נתקשר להזכיר בערב לפני</span></div>}
            <Btn v="quiet" onClick={() => set({ k: "cancel", eid: nx.e.id, day: nx.d })}>לא אוכל להגיע</Btn>
          </div>
        </section>
      ) : (
        <section className="ask">
          <h2>עוד אין פעילות השבוע</h2>
          <p>אפשר להתחיל מדבר אחד קטן.</p>
          <Btn v="main" big wide onClick={() => go("find")}>למצוא פעילות</Btn>
        </section>
      )}
      {up.length > 1 && (
        <section>
          <h2>השבוע שלך</h2>
          <ul className="wk">
            {up.slice(1).map((x) => (
              <li key={x.e.id + x.d}>
                <span className="d">{x.d - w.day < 2 ? rel(x.d, w.day) : DOW[wd(x.d)]}<small className="num">{x.s.hour}</small></span>
                <span><b>{tpl(x.s).name}</b><br /><span className="sm mut">{x.s.place}</span></span>
                <Btn v="quiet" onClick={() => set({ k: "cancel", eid: x.e.id, day: x.d })} aria-label={`לא אגיע ל${tpl(x.s).name} ${rel(x.d, w.day)}`}>לא אגיע</Btn>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" className="svc" style={{ display: "block", padding: 16 }} onClick={() => go("basket")}>
        <span className="row sp" style={{ marginBottom: 10 }}><b>נשארו לך {wa.free} נקודות החודש</b><Icon n="ChevronLeft" /></span>
        <Meter {...wa} />
      </button>
      {rec && !offers.length && (
        <section className="col">
          <h2>אולי יעניין אותך</h2>
          <SvcCard p={p} m={rec} onClick={() => set({ k: "svc", id: rec.s.id })} />
        </section>
      )}
      {p.callback === undefined && (
        <section className="help">
          <Icon n="Phone" s={26} />
          <div className="grow"><b>{comp}, המלווה שלך</b><p className="sm">שיחה אחרונה {ago(w.day - p.lastContact)}</p></div>
          <Btn onClick={() => { act({ t: "callback", pid: p.id }); done(`ביקשנו מ${comp} להתקשר אליך עד מחר.`); }}>שתתקשר אליי</Btn>
        </section>
      )}
    </>
  );
}

function Offer({ w, p, e, done }: P & { e: Enrollment; done: (t: string) => void }) {
  const s = svcOf(w, e.svc);
  const t = tpl(s);
  const old = p.enr.find((x) => x.id === e.replaces);
  const m = match(w, p, s);
  const comp = compName(w, p);
  const ans = (yes: boolean) => {
    act({ t: "answer", pid: p.id, eid: e.id, yes });
    done(yes ? `נרשמת ל${t.name}. ${s.hour ? `המפגש הראשון ${rel(sessions(s, w.day + 1, w.day + 9)[0]!, w.day)} ב-${s.hour}.` : "ניצור קשר לתיאום."}` : `בסדר גמור. ${comp} תדע שזה לא מתאים, ולא נציע את זה שוב.`);
  };
  return (
    <section className="offer" aria-label={`הצעה: ${t.name}`}>
      <div className="h"><Icon n="MessageCircle" />{e.by === "state" ? "התפנה מקום בשבילך" : `הצעה מ${comp}`}</div>
      <img src={imgOf(p.id, t)} alt="" style={{ width: "100%", height: 150, objectFit: "cover", display: "block" }} />
      <div className="b">
        <div><h2>{t.name}</h2>{e.note && <p className="mut">{e.note}</p>}</div>
        <ul className="facts">
          <li><Icon n="Clock" /><span>{daysText(s)}</span></li>
          <li><Icon n="MapPin" /><span>{s.place}{s.walk ? `, ${s.walk} דקות הליכה` : ""}</span></li>
          {e.buddy && <li><Icon n="Users" /><span>{e.escort !== undefined ? `${e.buddy}: באה איתך` : `הולכים יחד: ${e.buddy}`}</span></li>}
          {e.reminder && <li><Icon n="Phone" /><span>נתקשר להזכיר בערב לפני</span></li>}
          <li><Icon n="Heart" /><span>{m.why}</span></li>
          <li><Icon n="ShoppingBasket" /><span>{t.kind === "product" ? `${ptsOf(s)} נקודות, פעם אחת` : `${perMonth(s)} נקודות בחודש`}{extraOf(p, s) > 0 ? `, ועוד ${extraOf(p, s)} ₪ ${t.kind === "product" ? "" : "לכל מפגש "}מכיסך` : ""}{old ? `, במקום ${perMonth(svcOf(w, old.svc))}` : ""}</span></li>
        </ul>
        <Btn v="ok" big wide icon="Check" onClick={() => ans(true)}>מתאים לי</Btn>
        <Btn big wide onClick={() => ans(false)}>לא מתאים לי</Btn>
      </div>
    </section>
  );
}

function SvcCard({ p, m, onClick }: { p: Person; m: Match; onClick: () => void }) {
  const t = tpl(m.s);
  return (
    <button type="button" className="svc" onClick={onClick}>
      <img src={imgOf(p.id, t)} alt="" />
      <span className="t">
        <b>{t.name}</b>
        <span className="sm mut">{daysText(m.s)}</span>
        <span className="why">{m.why}</span>
        {m.block && <span className="sm mut">{m.block.code === "full" ? "מלא עכשיו, אפשר לחכות לתור" : m.block.text}</span>}
      </span>
    </button>
  );
}

function Find({ w, p, open: set }: P & { open: (o: Open) => void }) {
  const [g, setG] = useState<GoalId | "">("");
  const [n, setN] = useState(6);
  // קודם מה שאפשר להתחיל, אחר כך מוצרים, ובסוף מה שלא נכנס לסל כרגע
  const last = (m: Match) => (m.block && m.block.code !== "full" ? 2 : tpl(m.s).kind === "product" ? 1 : 0);
  const all = ranked(w, p).filter((m, i, a) => a.findIndex((x) => x.s.tpl === m.s.tpl) === i).sort((a, b) => last(a) - last(b));
  const xs = all.filter((m) => !g || tpl(m.s).goals.includes(g));
  return (
    <>
      <div><h1>מה בא לך לעשות?</h1><p className="mut">רק מה שקיים בשכונה ומתאים לך</p></div>
      <div className="chips" role="group" aria-label="סינון לפי מה שחשוב">
        <button type="button" className="chip" aria-pressed={!g} onClick={() => setG("")}>הכול</button>
        {GOAL_IDS.map((x) => (
          <button type="button" className="chip" key={x} aria-pressed={g === x} onClick={() => { setG(x); setN(6); }}><Icon n={GOALS[x].icon} s={18} />{GOALS[x].self}</button>
        ))}
      </div>
      <p className="sr" role="status">{xs.length} פעילויות</p>
      {xs.length ? (
        <ul className="col">{xs.slice(0, n).map((m) => <li key={m.s.id}><SvcCard p={p} m={m} onClick={() => set({ k: "svc", id: m.s.id })} /></li>)}</ul>
      ) : (
        <section className="ask">
          <h2>כל מה שיש כאן כבר בסל שלך</h2>
          <p>{compName(w, p)} יכולה לבדוק מה עוד אפשר.</p>
          {p.callback === undefined && <Btn v="main" big wide onClick={() => act({ t: "callback", pid: p.id })}>שתתקשר אליי</Btn>}
        </section>
      )}
      {xs.length > n && <Btn big wide onClick={() => setN(99)}>להראות עוד {xs.length - n}</Btn>}
    </>
  );
}

function Detail({ w, p, s, free, close, done }: P & { s: Service; free: number; close: () => void; done: (t: string) => void }) {
  const t = tpl(s);
  const m = match(w, p, s);
  const b = check(w, p, s);
  const now = costNow(w, s);
  const one = t.kind === "product";
  const comp = compName(w, p);
  const alts = w.services.filter((x) => x.tpl === s.tpl && x.nb === s.nb && x.id !== s.id && !check(w, p, x));
  const watch = m.watch.filter((x) => x !== "digital");
  const [alt, setAlt] = useState(s.id);
  const cur = svcOf(w, alt);
  const blk = alt === s.id ? b : check(w, p, cur);
  const join = () => {
    act({ t: "enroll", pid: p.id, svc: cur.id, role: "citizen" });
    const f = sessions(cur, w.day + 1, w.day + 9)[0];
    done(blk?.code === "full" ? `נכנסת לתור ל${t.name}. נודיע כשיתפנה מקום.` : one ? `הזמנו ${t.name}. ייצרו איתך קשר לתיאום ביקור.` : `נרשמת ל${t.name}. מתחילים ${rel(f!, w.day)} ב-${cur.hour}.`);
  };
  return (
    <Sheet
      title={t.name} onClose={close}
      foot={
        !blk ? <Btn v="ok" big wide icon="Check" onClick={join}>{one ? "להזמין" : "להירשם"}</Btn>
        : blk.code === "full" ? <Btn v="main" big wide onClick={join}>להיכנס לתור</Btn>
        : <Btn big wide icon="Phone" onClick={() => { act({ t: "callback", pid: p.id }); done(`ביקשנו מ${comp} להתקשר אליך.`); }}>לדבר על זה עם {comp}</Btn>
      }
    >
      <div className="col" style={{ gap: 16 }}>
        <img src={imgOf(p.id, t)} alt="" style={{ width: "100%", height: 170, objectFit: "cover", borderRadius: 14 }} />
        <p>{t.desc}</p>
        {alts.length > 0 && (
          <div className="col" role="radiogroup" aria-label="בחירת מועד">
            {[s, ...alts].map((x) => (
              <button type="button" key={x.id} role="radio" aria-checked={alt === x.id} className="opt" onClick={() => setAlt(x.id)}>
                <i className="k">{alt === x.id && <Icon n="Check" s={14} />}</i><b>{daysText(x)}</b><span>{x.place}, {x.walk} דקות הליכה</span>
              </button>
            ))}
          </div>
        )}
        <ul className="facts">
          {!alts.length && <li><Icon n="Clock" /><span>{daysText(cur)}</span></li>}
          {!alts.length && <li><Icon n="MapPin" /><span>{cur.place}{cur.walk ? `, ${cur.walk} דקות הליכה מהבית` : ""}</span></li>}
          <li><Icon n="Heart" /><span>{m.why}</span></li>
          <li><Icon n="ShoppingBasket" /><span>
            {one ? <><b>{ptsOf(cur)} נקודות</b>, פעם אחת</> : <><b>{perMonth(cur)} נקודות בחודש</b>{now ? `. עד סוף החודש יירדו ${now}` : ""}</>}. פנויות לך {free}.
            {extraOf(p, cur) > 0 && ` בנוסף משלמים ${extraOf(p, cur)} ₪${one ? "" : " לכל מפגש"}.`}{p.disc ? ` זה אחרי הנחה של ${p.disc.pct}%.` : ""}
          </span></li>
          <li><Icon n="Undo2" /><span>{t.kind === "single" || t.kind === "home" ? "אפשר לבטל בלי לאבד נקודות עד 48 שעות לפני." : one ? (t.cat === "qol" ? "אפשר לבטל עד המימוש." : "אפשר לבטל עד התקנה.") : "אם לא מגיעים, לא יורדות נקודות."}</span></li>
        </ul>
        {watch.length > 0 && !blk && (
          <div className="ask"><p><b>אמרת לנו: {watch.map((x) => BARRIERS[x].self).join(", ")}.</b> אפשר להירשם, ו{comp} תתקשר לפני המפגש הראשון כדי לעזור.</p></div>
        )}
        {blk && blk.code !== "full" && (
          <div className="ask"><p><b>אי אפשר להירשם לזה עכשיו.</b> {blk.text}. {blk.code === "points" || blk.code === "month" ? "אפשר להחליף משהו שכבר בסל." : blk.code === "clash" ? "אפשר לבחור אחד מהם." : ""}</p></div>
        )}
        {blk?.code === "full" && <div className="ask"><p><b>הקבוצה מלאה.</b> אפשר לחכות בתור. הבקשה נספרת, וכשהרבה מחכים פותחים קבוצה נוספת.</p></div>}
      </div>
    </Sheet>
  );
}

function Why({ w, p, close, done }: P & { close: () => void; done: (t: string) => void }) {
  const [b, setB] = useState<BarrierId | null>(null);
  const comp = compName(w, p);
  const xs: BarrierId[] = ["fall", "alone", "hours", "far", "shy", "mood"];
  return (
    <Sheet
      title="מה מקשה עליך להגיע?" onClose={close}
      foot={<Btn v="main" big wide disabled={!b} onClick={() => {
        act({ t: "goals", pid: p.id, goals: p.goals, barriers: [...open(p).filter((x) => x !== b), b!], role: "citizen", call: true });
        done(`תודה שסיפרת. ${comp} תתקשר אליך עד מחר עם הצעה.`);
      }}>לשלוח ל{comp}</Btn>}
    >
      <div className="col">
        <div className="col" role="radiogroup" aria-label="סיבה">
          {xs.map((x) => (
            <button type="button" key={x} role="radio" aria-checked={b === x} className="opt" onClick={() => setB(x)}>
              <i className="k">{b === x && <Icon n="Check" s={14} />}</i><b>{BARRIERS[x].self}</b>
            </button>
          ))}
        </div>
        <p className="sm mut">רק {comp} רואה את זה. המפעיל והמטה לא.</p>
      </div>
    </Sheet>
  );
}

function Cancel({ w, p, eid, day, close, done }: P & { eid: string; day: number; close: () => void; done: (t: string) => void }) {
  const e = p.enr.find((x) => x.id === eid);
  if (!e) return null;
  const s = svcOf(w, e.svc);
  const t = tpl(s);
  const late = lateFee(t.kind, day - w.day);
  const n = ptsOf(s);
  return (
    <Sheet title={`לא אגיע ${rel(day, w.day)}`} onClose={close} foot={<><Btn v="main" big wide onClick={() => { act({ t: "cancel", pid: p.id, eid, day, role: "citizen" }); done(`עדכנו את ${s.provider}. ${late ? `ירדו ${n} נקודות.` : `${n} נקודות חזרו לסל.`}`); }}>להודיע שלא אגיע</Btn><Btn big wide onClick={close}>בכל זאת אגיע</Btn></>}>
      <p><b>{t.name}</b>, {rel(day, w.day)} ב-{s.hour}.</p>
      <p style={{ marginTop: 10 }}>{late ? `זה פחות מ-48 שעות לפני, ולכן ${n} הנקודות יירדו.` : `${n} הנקודות יחזרו לסל, והמקום שלך בקבוצה נשמר.`}</p>
    </Sheet>
  );
}
function Leave({ w, p, eid, close, done }: P & { eid: string; close: () => void; done: (t: string) => void }) {
  const e = p.enr.find((x) => x.id === eid);
  if (!e) return null;
  const t = tpl(svcOf(w, e.svc));
  return (
    <Sheet title={e.status === "wait" ? "לצאת מהתור" : "להפסיק פעילות"} onClose={close} foot={<><Btn v="main" big wide onClick={() => { act({ t: "leave", pid: p.id, eid, role: "citizen" }); done(`יצאת מ${t.name}.${e.status === "wait" ? "" : " הנקודות חזרו לסל."}`); }}>כן, לצאת</Btn><Btn big wide onClick={close}>להישאר</Btn></>}>
      <p><b>{t.name}</b>. {e.status === "wait" ? "המקום בתור יעבור לבא אחריך." : "הנקודות השמורות חוזרות מיד, והמקום עובר למי שמחכה. אפשר לחזור כשיש מקום."}</p>
    </Sheet>
  );
}

function Basket({ w, p, open: set }: P & { open: (o: Open) => void }) {
  const wa = wallet(w, p);
  const act_ = active(p).filter((e) => tpl(svcOf(w, e.svc)).kind !== "product");
  const wait = p.enr.filter((e) => e.status === "wait");
  const led = p.led.filter((l) => l[0] >= monthStart(w.day)).slice().reverse();
  const name = (id: string) => { const e = p.enr.find((x) => x.id === id); return e ? tpl(svcOf(w, e.svc)).name : "פעילות"; };
  return (
    <>
      <h1>הסל שלי</h1>
      <section className="purse">
        <p><span className="n num">{wa.free}</span> נקודות פנויות מתוך {wa.total}</p>
        <Meter {...wa} />
        <p className="sm mut">השתמשת ב-{wa.used}. שמורות למפגשים עד סוף החודש: {wa.held}. ב-{dm(monthEnd(w.day))} הסל מתמלא מחדש.</p>
        {(p.bonus ?? []).filter((b) => b[0] >= monthStart(w.day)).map((b, i) => <p key={i} className="row"><Icon n="HandHeart" /><span><b>{b[1]} נקודות נוספו.</b> תודה ש{THANKS[b[2]]}.</span></p>)}
      </section>
      <section>
        <h2>מה יש בסל</h2>
        {act_.length ? (
          <ul className="wk">
            {act_.map((e) => { const s = svcOf(w, e.svc); return (
              <li key={e.id} style={{ gridTemplateColumns: "1fr auto" }}>
                <span><b>{tpl(s).name}</b><br /><span className="sm mut">{daysText(s)}. {perMonth(s)} נקודות בחודש</span></span>
                <Btn v="quiet" onClick={() => set({ k: "leave", eid: e.id })} aria-label={`להפסיק ${tpl(s).name}`}>להפסיק</Btn>
              </li>); })}
          </ul>
        ) : <p className="mut">עוד אין פעילות בסל.</p>}
      </section>
      {wait.length > 0 && (
        <section>
          <h2>מחכים לתור</h2>
          <ul className="wk">
            {wait.map((e) => (
              <li key={e.id} style={{ gridTemplateColumns: "1fr auto" }}>
                <span><b>{tpl(svcOf(w, e.svc)).name}</b><br /><span className="sm mut">בתור {w.day - e.start} ימים. לא יורדות נקודות בזמן שמחכים.</span></span>
                <Btn v="quiet" onClick={() => set({ k: "leave", eid: e.id })} aria-label={`לצאת מהתור ל${tpl(svcOf(w, e.svc)).name}`}>לצאת</Btn>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>על מה ירדו נקודות ב{MONTHS[date(w.day).getUTCMonth()]}</h2>
        {led.length ? <ul className="led">{led.map((l, i) => <li key={i}><span>{name(l[2])}<br /><span className="sm mut">{DOW[wd(l[0])]}, {dm(l[0])}</span></span><b className="num">{l[1]}</b></li>)}</ul> : <p className="mut">עוד לא ירדו נקודות החודש.</p>}
      </section>
    </>
  );
}

function Me({ w, p, z, setZ, done }: P & { z: number; setZ: (n: number) => void; done: (t: string) => void }) {
  const [ap, setAp] = useState("");
  const [told, setTold] = useState(false);
  const [gs, setGs] = useState(p.goals);
  const [bs, setBs] = useState<BarrierId[]>(open(p));
  const key = `${p.goals.join()}|${open(p).join()}`;
  useEffect(() => { setGs(p.goals); setBs(open(p)); }, [key]);
  const dirty = gs.join() !== p.goals.join() || [...bs].sort().join() !== [...open(p)].sort().join();
  const log = w.log.filter((l) => l.pid === p.id && l.role !== "citizen" && l.role !== "system").slice(-6).reverse();
  return (
    <>
      <div><h1>{full(p)}</h1><p className="mut">מה שכתוב כאן קובע מה מציעים לך</p></div>
      <section className="col">
        <h2>מה חשוב לך</h2>
        <p className="sm mut">עד שלושה. הראשון חשוב ביותר.</p>
        <div className="big-chips">
          {GOAL_IDS.map((g) => { const i = gs.indexOf(g); return (
            <button type="button" key={g} className="chip" aria-pressed={i >= 0} onClick={() => setGs(i >= 0 ? gs.filter((x) => x !== g) : [...gs, g].slice(-3))}><Icon n={GOALS[g].icon} />{GOALS[g].self}{i >= 0 && <b className="num" style={{ marginInlineStart: "auto" }}>{i + 1}</b>}</button>); })}
        </div>
      </section>
      <section className="col">
        <h2>מה מקשה עליך</h2>
        <div className="big-chips">
          {BARRIER_IDS.map((b) => <button type="button" key={b} className="chip" aria-pressed={bs.includes(b)} onClick={() => setBs(bs.includes(b) ? bs.filter((x) => x !== b) : [...bs, b])}>{BARRIERS[b].self}</button>)}
        </div>
        {dirty && <Btn v="main" big wide disabled={!gs.length} onClick={() => { act({ t: "goals", pid: p.id, goals: gs, barriers: bs, role: "citizen" }); done("עודכן. ההצעות שלך השתנו בהתאם."); }}>לשמור</Btn>}
      </section>
      {p.family && (
        <section className="row sp">
          <div className="grow"><h2>{p.family.name}, {p.family.rel}</h2><p className="sm mut">{p.family.on ? "יכולה להירשם ולבטל בשמך. לא רואה מה סיפרת על קשיים." : "לא רואה ולא עושה דבר בשמך."}</p></div>
          <button type="button" role="switch" className="sw" aria-checked={p.family.on} aria-label={`הרשאה ל${p.family.name}`} onClick={() => act({ t: "family", pid: p.id, on: !p.family!.on })} />
        </section>
      )}
      <section className="col">
        <h2>גודל האותיות</h2>
        <div className="row" role="group" aria-label="גודל האותיות">
          {[1, 1.15, 1.3].map((x, i) => <Btn key={x} className="grow" v={z === x ? "main" : "line"} aria-pressed={z === x} onClick={() => setZ(x)}><span style={{ fontSize: `${1 + i * 0.22}em` }}>א</span><span className="sr">{["רגיל", "גדול", "גדול מאוד"][i]}</span></Btn>)}
        </div>
      </section>
      <section className="col">
        <h2>לא מסכימים עם החלטה?</h2>
        {told ? <p role="status">הפנייה נשלחה לוועדה. התשובה תגיע {say(p, "אליך", "אלייך")} דרך {compName(w, p)}.</p> : <>
          <label className="col" style={{ gap: 6 }}><span>אפשר לבקש שוועדת הסל תבדוק שוב, למשל אם לא אושרה הנחה או שירות.</span><textarea value={ap} onChange={(e) => setAp(e.target.value)} placeholder="מה ביקשת, ולמה זה חשוב" /></label>
          <Btn big wide disabled={!ap.trim()} onClick={() => { act({ t: "appeal", pid: p.id, why: ap.trim(), role: "citizen" }); setTold(true); }}>לשלוח לוועדה</Btn>
        </>}
      </section>
      <section>
        <h2>מי ראה ומה נרשם עליי</h2>
        <ul className="led">{log.map((l, i) => <li key={i}><span>{l.kind === "view" ? `${l.who} צפתה בתיק` : l.text}<br /><span className="sm mut">{l.who}, {rel(l.day, w.day)}</span></span></li>)}</ul>
      </section>
    </>
  );
}
