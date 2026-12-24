// שתי התצוגות של המסך הראשי: לבחור (המדף) והשבוע שלי. המסך לא מחשב: הכול מגיע מהמנוע.
import { useEffect, useMemo, useRef, useState } from "react";
import { recorded, sessions, tpl } from "@sal-ishi/engine/core";
import { CATS, GOALS, GOAL_IDS } from "@sal-ishi/engine/data";
import { market, search, week, type Filter } from "@sal-ishi/engine/find";
import type { Match } from "@sal-ishi/engine/match";
import type { Cat, Enrollment, Service } from "@sal-ishi/engine/types";
import { DOW, dm, rel, wd } from "@sal-ishi/engine/util";
import { act } from "../store";
import { Btn, Icon, IMG, imgOf } from "../ui/kit";
import { ActivityCard, CAT_ICON } from "./ActivityCard";
import type { Open, P } from "./Citizen";
import { useT } from "./text";

/** תמונה לתחום. למוצרים ולאיכות חיים סמל */
const DOOR: Record<Cat, string | undefined> = { belonging: "games", health_function: "balance", resilience: "give", digital: "phone", prevention_products: undefined, qol: undefined };
const CAT_LIST = Object.keys(CATS) as Cat[];

/** שורת כרטיסים שנגללת לצד, בתוך עצמה */
function Shelf({ title, more, onMore, children }: { title: string; more?: string; onMore?: () => void; children: React.ReactNode }) {
  return (
    <section className="shelf">
      <div className="row sp"><h2>{title}</h2>{more && <Btn v="quiet" onClick={onMore}>{more}</Btn>}</div>
      <ul aria-label={title}>{children}</ul>
    </section>
  );
}

const QUICK = [["near", "קרוב לבית", "MapPin"], ["home", "בלי לצאת", "House"], ["am", "בבוקר", "Sun"], ["open", "יש מקום", "Check"]] as const;
export const filtering = (f: Filter) => !!(f.q?.trim() || f.cat || f.goal || f.day !== undefined || f.near || f.home || f.am || f.open);

export function Market({ w, p, f, set, open, comp, under }: P & { f: Filter; set: (f: Filter) => void; open: (o: Open) => void; comp: string; under?: React.ReactNode }) {
  const x = useT();
  const [goals, setGoals] = useState(false);
  const [n, setN] = useState(6);
  const on = filtering(f);
  const shelf = useMemo(() => market(w, p), [w, p]);
  const xs = useMemo(() => (on ? search(w, p, f) : []), [w, p, f]);
  useEffect(() => setN(6), [f]);
  const limit = p.limit?.st === "ask" || p.limit?.st === "no";
  const card = (m: Match, pick?: boolean) => <li key={m.s.id}><ActivityCard w={w} p={p} m={m} onOpen={() => open({ k: "svc", id: m.s.id, ...(pick ? { rec: true } : {}) })} /></li>;
  const clear = () => set({});
  return (
    <>
      <section className="col">
        <h2 id="want">{x("מה בא לך לעשות?")}</h2>
        <div className="search"><Icon n="Search" s={24} /><input type="search" value={f.q ?? ""} onChange={(e) => set({ ...f, q: e.target.value })} aria-label={x("חיפוש פעילות")} placeholder={x("למשל: לשיר, ללכת, ללמוד טלפון")} /></div>
        <div className="chips" role="group" aria-label={x("סינון מהיר")}>
          {f.day !== undefined && <button type="button" className="chip" aria-pressed onClick={() => set({ ...f, day: undefined })}>{x("יום {d}", { d: x(DOW[f.day]!) })}<Icon n="X" s={16} /></button>}
          {QUICK.map(([k, name, ic]) => <button type="button" key={k} className="chip" aria-pressed={!!f[k]} onClick={() => set({ ...f, [k]: !f[k] })}><Icon n={ic} s={18} />{x(name)}</button>)}
          <button type="button" className="chip" aria-expanded={goals} aria-pressed={!!f.goal} onClick={() => setGoals(!goals)}><Icon n="Heart" s={18} />{f.goal ? x(GOALS[f.goal].self) : x("לפי מה שחשוב לי")}</button>
        </div>
        {goals && (
          <div className="chips" role="group" aria-label={x("סינון לפי מה שחשוב")}>
            {[...p.goals, ...GOAL_IDS.filter((g) => !p.goals.includes(g))].map((g) => <button type="button" key={g} className="chip" aria-pressed={f.goal === g} onClick={() => { set({ ...f, goal: f.goal === g ? undefined : g }); setGoals(false); }}><Icon n={GOALS[g].icon} s={18} />{x(GOALS[g].self)}</button>)}
          </div>
        )}
        {!f.q?.trim() && <div className="doors" role="group" aria-label={x("תחומים")}>
          {CAT_LIST.map((c) => {
            const count = shelf.rows.find((r) => r.cat === c)?.n ?? 0;
            const pic = DOOR[c];
            return (
              <button type="button" key={c} aria-pressed={f.cat === c} disabled={!count} style={{ background: CATS[c].bg, color: CATS[c].c }} onClick={() => set({ ...f, cat: f.cat === c ? undefined : c })}>
                {pic ? <img src={IMG[pic]} alt="" /> : <span className="ph"><Icon n={CAT_ICON[c]} s={30} /></span>}
                <b>{x(CATS[c].short)}</b>
                <small>{!count ? x("אין כרגע") : count === 1 ? x("אפשרות אחת") : x("{n} אפשרויות", { n: count })}</small>
              </button>
            );
          })}
        </div>}
      </section>
      {under}
      {limit && <section className="help"><Icon n="ShieldCheck" s={26} /><p>{p.limit!.st === "ask" ? x("פעילות גופנית לא מוצגת עד ש{c} תברר מה מתאים לך.", { c: comp }) : x("כמו שסיכמת עם {c}, פעילות גופנית לא מוצגת כאן.", { c: comp })}</p></section>}
      {on ? (
        <section className="col">
          <div className="row sp wrap">
            <h2 role="status">{xs.close ? x("לא מצאנו בדיוק את זה. אולי אחד מאלה:") : xs.length === 1 ? x("אפשרות אחת") : x("{n} אפשרויות", { n: xs.length })}</h2>
            <Btn icon="X" onClick={clear}>{x("לנקות")}</Btn>
          </div>
          <ul className="grid">{xs.slice(0, n).map((m) => card(m))}</ul>
          {xs.length > n && <Btn big wide onClick={() => setN(99)}>{x("להראות עוד {n}", { n: xs.length - n })}</Btn>}
        </section>
      ) : shelf.rows.length ? (
        <>
          {shelf.picks.length > 0 && <Shelf title={x("נבחרו בשבילך")}>{shelf.picks.map((m) => card(m, true))}</Shelf>}
          {shelf.rows.filter((r) => r.list.length).map((r) => (
            <Shelf key={r.cat} title={x(CATS[r.cat].name)} more={x("לכל ה{c}", { c: x(CATS[r.cat].short) })} onMore={() => { set({ cat: r.cat }); document.getElementById("want")?.scrollIntoView(); }}>{r.list.map((m) => card(m))}</Shelf>
          ))}
        </>
      ) : (
        <section className="ask">
          <h2>{x("כל מה שיש כאן כבר בסל שלך")}</h2>
          <p>{x("{c} יכולה לבדוק מה עוד אפשר.", { c: comp })}</p>
          {p.callback === undefined && <Btn v="main" big wide onClick={() => act({ t: "callback", pid: p.id })}>{x("שתתקשר אליי")}</Btn>}
        </section>
      )}
    </>
  );
}

export function Week({ w, p, fresh, open, choose }: P & { fresh?: Enrollment; open: (o: Open) => void; choose: (day: number) => void }) {
  const x = useT();
  const days = useMemo(() => week(w, p), [w, p]);
  const mark = useRef<HTMLDivElement>(null);
  useEffect(() => { mark.current?.scrollIntoView({ block: "center" }); }, [fresh?.id]);
  let marked = false;
  return (
    <section className="col">
      <h2>{x("השבוע שלי")}</h2>
      <ol className="days">
        {days.map((day) => {
          const i = wd(day.d);
          const today = day.d === w.day;
          return (
            <li key={day.d} aria-current={today ? "date" : undefined} className={day.past ? "past" : undefined}>
              <h3>{x("יום {d}", { d: x(DOW[i]!) })}<small>{today ? x("היום") : dm(day.d)}</small></h3>
              {day.items.map((v) => {
                // הפעם הקרובה של היום הזה, שאליה אפשר להודיע "לא אגיע"
                const next = !day.past && sessions(v.s, day.d, day.d + 1).length && !recorded(v.e, day.d) ? day.d : undefined;
                const isNew = v.e.id === fresh?.id;
                const first = isNew && !marked;
                if (first) marked = true;
                return (
                  <div key={v.e.id} ref={first ? mark : undefined} className={`ev${isNew ? " new" : ""}${v.off ? " off" : ""}`}>
                    <img src={imgOf(tpl(v.s))} alt="" />
                    <div>
                      <b className="num">{v.s.hour}</b>
                      <span>{x(tpl(v.s).name)}</span>
                      {isNew && <em>{x("חדש")}</em>}
                      {v.result ? <em className={v.result}>{v.result === "came" ? x("הגעת") : v.result === "missed" ? x("לא היית") : v.result === "cancelled" ? x("בוטל") : x("עוד לא דווח")}</em> : v.off && <em>{x("אין מפגש")}</em>}
                      {next !== undefined && !v.off && <Btn v="quiet" onClick={() => open({ k: "cancel", eid: v.e.id, day: next })} aria-label={`${x("לא אגיע")}: ${x(tpl(v.s).name)}, ${x(rel(next, w.day))}`}>{x("לא אגיע")}</Btn>}
                    </div>
                  </div>
                );
              })}
              {day.past ? !day.items.length && <p className="mut sm">{x("לא היה כלום")}</p> : (
              <button type="button" className="plus" onClick={() => choose(i)} aria-label={`${day.items.length ? x("עוד משהו") : x("לבחור פעילות")}: ${x("יום {d}", { d: x(DOW[i]!) })}`}>
                <Icon n="Plus" s={20} />{day.items.length ? x("עוד משהו") : x("לבחור פעילות")}
              </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
