// החלונות של האזרח: פרטי שירות, לא אגיע, מה מקשה, ומה לא מתאים.
import { useMemo, useState } from "react";
import { check, costNow, extraOf, open, perMonth, ptsOf, sessions, svcOf, tpl, wallet } from "@sal-ishi/engine/core";
import { BARRIERS } from "@sal-ishi/engine/data";
import { alternatives, NOPE, NOPES, swaps } from "@sal-ishi/engine/fit";
import { match } from "@sal-ishi/engine/match";
import { lateFee } from "@sal-ishi/engine/sim";
import type { BarrierId, NopeId, Service } from "@sal-ishi/engine/types";
import { DOW, rel } from "@sal-ishi/engine/util";
import { act } from "../store";
import { Btn, Icon, imgOf, Sheet } from "../ui/kit";
import { compName, type P } from "./Citizen";
import { useT, type X } from "./text";

type S = P & { close: () => void; done: (t: string) => void };
export const daysText = (x: X, s: Service) => (s.hour ? x(s.days.length > 1 ? "ימי {d}, {h}" : "יום {d}, {h}", { d: s.days.map((d) => x(DOW[d]!)).join(x(" ו")), h: s.hour }) : x("ביקור אחד בבית"));

export function Detail({ w, p, s, rec, close, done }: S & { s: Service; rec?: boolean }) {
  const x = useT();
  const t = tpl(s);
  const one = t.kind === "product";
  const comp = compName(w, p);
  const alts = w.services.filter((v) => v.tpl === s.tpl && v.nb === s.nb && v.id !== s.id && !check(w, p, v));
  const [alt, setAlt] = useState(s.id);
  const cur = svcOf(w, alt);
  const m = match(w, p, cur);
  const watch = m.watch.filter((v) => v !== "digital");
  const blk = check(w, p, cur);
  const now = costNow(w, cur);
  const more = extraOf(p, cur);
  const free = wallet(w, p).free;
  const outs = blk && blk.code !== "full" ? swaps(w, p, cur) : [];
  const [out, setOut] = useState("");
  const pick = outs.find((e) => e.id === out) ?? (outs.length === 1 ? outs[0] : undefined);
  const join = () => {
    if (outs.length) act({ t: "swap", pid: p.id, eid: pick!.id, svc: cur.id, role: "citizen" });
    else act({ t: "enroll", pid: p.id, svc: cur.id, role: "citizen", ...(rec ? { rec: true } : {}) });
    const f = sessions(cur, w.day + 1, w.day + 9)[0];
    done(blk?.code === "full" ? x("נכנסת לתור ל{s}. נודיע כשיתפנה מקום.", { s: x(t.name) }) : one || f === undefined ? x("הזמנו {s}. ייצרו איתך קשר לתיאום.", { s: x(t.name) }) : x("נרשמת ל{s}. מתחילים {d} ב-{h}.", { s: x(t.name), d: x(rel(f, w.day)), h: cur.hour }));
  };
  return (
    <Sheet
      title={x(t.name)} onClose={close}
      foot={
        !blk ? <Btn v="ok" big wide icon="Check" onClick={join}>{one ? x("להזמין") : x("להירשם")}</Btn>
        : blk.code === "full" ? <Btn v="main" big wide onClick={join}>{x("להיכנס לתור")}</Btn>
        : outs.length ? <Btn v="ok" big wide icon="ArrowLeftRight" disabled={!pick} onClick={join}>{x("להחליף")}</Btn>
        : <Btn big wide icon="Phone" onClick={() => { act({ t: "callback", pid: p.id }); done(x("ביקשנו מ{c} להתקשר אליך עד מחר.", { c: comp })); }}>{x("לדבר על זה עם {c}", { c: comp })}</Btn>
      }
    >
      <div className="col cz-sheet">
        <img src={imgOf(p.id, t)} alt="" className="hero" />
        <p className="whyl big">{x.b(m.why)}</p>
        <p>{x(t.desc)}</p>
        {outs.length > 0 && (
          <div className="ask">
            <p><b>{x("כדי שזה ייכנס לסל, משהו אחר יוצא.")}</b> {x("מה להחליף?")}</p>
            <div className="col" role="radiogroup" aria-label={x("מה להחליף?")} style={{ gap: 8 }}>{outs.map((e) => <button type="button" role="radio" key={e.id} aria-checked={pick === e} className="opt" onClick={() => setOut(e.id)}><i className="k">{pick === e && <Icon n="Check" s={14} />}</i><b>{x(tpl(svcOf(w, e.svc)).name)}</b><span>{daysText(x, svcOf(w, e.svc))}</span></button>)}</div>
          </div>
        )}
        {alts.length > 0 && (
          <div className="col" role="radiogroup" aria-label={x("בחירת מועד")}>
            {[s, ...alts].map((v) => (
              <button type="button" key={v.id} role="radio" aria-checked={alt === v.id} className="opt" onClick={() => setAlt(v.id)}>
                <i className="k">{alt === v.id && <Icon n="Check" s={14} />}</i><b>{daysText(x, v)}</b><span>{v.place}, {x("{n} דקות הליכה", { n: v.walk })}</span>
              </button>
            ))}
          </div>
        )}
        <ul className="facts">
          {!alts.length && <li><Icon n="Clock" /><span>{daysText(x, cur)}</span></li>}
          {!alts.length && <li><Icon n="MapPin" /><span>{cur.place}{cur.walk ? `, ${x("{n} דקות הליכה", { n: cur.walk })}` : ""}</span></li>}
          <li><Icon n="ShoppingBasket" /><span><b>{one ? x("{n} נקודות, פעם אחת", { n: ptsOf(cur) }) : x("{n} נקודות בחודש", { n: perMonth(cur) })}</b>. {one ? "" : `${x("עד סוף החודש: {n}", { n: now })}. `}{x("פנויות לך {n}.", { n: free })}</span></li>
          <li><Icon n="Wallet" /><span>{more > 0 ? <b>{one ? x("ועוד {n} ₪ מכיסך", { n: more }) : x("ועוד {n} ₪ מכיסך לכל מפגש", { n: more })}</b> : x("בלי תשלום מכיסך")}{p.disc && more > 0 ? `. ${x("אחרי הנחה של {n}%", { n: p.disc.pct })}` : ""}</span></li>
          <li><Icon n="Undo2" /><span>{t.kind === "single" || t.kind === "home" ? x("אפשר לבטל בלי לאבד נקודות עד 48 שעות לפני.") : one ? x("אפשר לבטל עד שזה מגיע אליך.") : x("אם לא מגיעים, לא יורדות נקודות.")}</span></li>
        </ul>
        {watch.length > 0 && !blk && <div className="ask"><p><b>{x("אמרת לנו: {b}.", { b: watch.map((v) => x(BARRIERS[v].self)).join(", ") })}</b> {x("אפשר להירשם, ו{c} תתקשר לפני המפגש הראשון כדי לעזור.", { c: comp })}</p></div>}
        {blk && blk.code !== "full" && !outs.length && <div className="ask"><p><b>{x("אי אפשר להירשם לזה עכשיו.")}</b> {x.b(blk.text)}.</p></div>}
        {blk?.code === "full" && <div className="ask"><p><b>{x("הקבוצה מלאה.")}</b> {x("אפשר לחכות בתור. כשהרבה מחכים, פותחים קבוצה נוספת.")}</p></div>}
      </div>
    </Sheet>
  );
}

/** משהו לא מתאים: סיבה אחת, ומיד שתי חלופות. אותו חלון בדחיית הצעה, בעזיבה ואחרי מפגש */
export function Change({ w, p, eid, from, day, close, done }: S & { eid: string; from: "offer" | "leave" | "felt"; day?: number }) {
  const x = useT();
  const [why, setWhy] = useState<NopeId | "bad" | null>(null);
  const e = p.enr.find((v) => v.id === eid);
  const xs = useMemo(() => (e && why && why !== "bad" ? alternatives(w, p, e.svc, why, from === "offer" ? undefined : eid) : []), [why, eid]);
  if (!e) return null;
  const s = svcOf(w, e.svc);
  const n = x(tpl(s).name);
  const comp = compName(w, p);
  const wait = e.status === "wait";
  const w_ = why && why !== "bad" ? { why } : {};
  const felt = () => { if (from === "felt" && day !== undefined) act({ t: "felt", pid: p.id, eid, day, v: 0, ...w_, ...(why === "bad" ? { bad: true } : {}) }); };
  const take = (to: Service) => {
    felt();
    if (from === "offer") { act({ t: "answer", pid: p.id, eid, yes: false, ...w_ }); act({ t: "enroll", pid: p.id, svc: to.id, role: "citizen" }); } else act({ t: "swap", pid: p.id, eid, svc: to.id, role: "citizen", ...w_ });
    const f = sessions(to, w.day + 1, w.day + 9)[0];
    done(f === undefined ? x("הזמנו {s}. ייצרו איתך קשר לתיאום.", { s: x(tpl(to).name) }) : x("נרשמת ל{s}. מתחילים {d} ב-{h}.", { s: x(tpl(to).name), d: x(rel(f, w.day)), h: to.hour }));
  };
  const end = () => {
    felt();
    if (from === "offer") act({ t: "answer", pid: p.id, eid, yes: false, ...w_ });
    if (from === "leave") act({ t: "leave", pid: p.id, eid, role: "citizen", ...w_ });
    done(why === "bad" ? x("תודה שסיפרת. {c} תתקשר אליך עד מחר, וגם רכז השכונה יבדוק.", { c: comp }) : from === "offer" ? x("בסדר גמור. {c} תדע שזה לא מתאים.", { c: comp }) : from === "leave" ? (wait ? x("יצאת מהתור ל{s}.", { s: n }) : x("יצאת מ{s}. הנקודות חזרו לסל.", { s: n })) : x("תודה שסיפרת. {c} תתקשר אליך עד מחר.", { c: comp }));
  };
  const last = from === "offer" ? "לא תודה, בלי החלפה" : from === "leave" ? (wait ? "כן, לצאת מהתור" : "להפסיק בלי להחליף") : why === "bad" ? "לספר למלווה ולרכז" : "להישאר, ולספר למלווה";
  if (wait) return <Sheet title={x("לצאת מהתור")} onClose={close} foot={<><Btn v="main" big wide onClick={end}>{x(last)}</Btn><Btn big wide onClick={close}>{x("להישאר בתור")}</Btn></>}><p><b>{n}</b>. {x("המקום בתור יעבור לבא אחריך.")}</p></Sheet>;
  return (
    <Sheet title={from === "leave" ? n : x("מה לא התאים?")} onClose={close} foot={<Btn v={why === "bad" || (why && !xs.length) ? "main" : "line"} big wide disabled={!why && from !== "leave"} onClick={end}>{x(last)}</Btn>}>
      <div className="col cz-sheet">
        {from === "leave" && <h3>{x("מה לא מתאים?")}</h3>}
        <div className="col" role="radiogroup" aria-label={x("מה לא מתאים?")} style={{ gap: 8 }}>
          {([...NOPES, ...(from === "felt" ? ["bad" as const] : [])]).filter((v) => !why || v === why).map((v) => (
            <button type="button" key={v} role="radio" aria-checked={why === v} className="opt" onClick={() => setWhy(why === v ? null : v)}>
              <i className="k">{why === v && <Icon n="Check" s={14} />}</i><b>{x(v === "bad" ? "משהו לא היה בסדר" : NOPE[v].self)}</b>
            </button>
          ))}
        </div>
        {why === "bad" && <p>{x("אפשר לספר ל{c} בטלפון. לא צריך לכתוב כאן כלום.", { c: comp })}</p>}
        {why && why !== "bad" && (xs.length ? (
          <div className="col" role="group" aria-label={x("אפשר במקום")}>
            <h3>{x("אפשר במקום")}</h3>
            {xs.map((m) => (
              <div key={m.s.id} className="alt">
                <img src={imgOf(p.id, tpl(m.s))} alt="" />
                <div><b>{x(tpl(m.s).name)}</b><span className="sm mut">{daysText(x, m.s)}{m.s.walk ? `. ${x("{n} דקות הליכה", { n: m.s.walk })}` : ""}</span><Btn v="ok" onClick={() => take(m.s)} aria-label={`${x("להחליף לזה")}: ${x(tpl(m.s).name)}`}>{x("להחליף לזה")}</Btn></div>
              </div>
            ))}
          </div>
        ) : <p>{x("אין כרגע חלופה פנויה בשכונה. {c} תחפש יחד איתך.", { c: comp })}</p>)}
      </div>
    </Sheet>
  );
}

export function Why({ w, p, close, done }: S) {
  const x = useT();
  const [b, setB] = useState<BarrierId | null>(null);
  const comp = compName(w, p);
  const xs: BarrierId[] = ["fall", "alone", "hours", "far", "shy", "mood"];
  return (
    <Sheet
      title={x("מה מקשה עליך להגיע?")} onClose={close}
      foot={<Btn v="main" big wide disabled={!b} onClick={() => {
        act({ t: "goals", pid: p.id, goals: p.goals, barriers: [...open(p).filter((v) => v !== b), b!], role: "citizen", call: true });
        done(x("תודה שסיפרת. {c} תתקשר אליך עד מחר.", { c: comp }));
      }}>{x("לשלוח ל{c}", { c: comp })}</Btn>}
    >
      <div className="col cz-sheet">
        <div className="col" role="radiogroup" aria-label={x("מה מקשה עליך להגיע?")}>
          {xs.map((v) => (
            <button type="button" key={v} role="radio" aria-checked={b === v} className="opt" onClick={() => setB(v)}>
              <i className="k">{b === v && <Icon n="Check" s={14} />}</i><b>{x(BARRIERS[v].self)}</b>
            </button>
          ))}
        </div>
        <p className="sm mut">{x("רק {c} רואה את זה. המפעיל והמטה לא.", { c: comp })}</p>
      </div>
    </Sheet>
  );
}

export function Cancel({ w, p, eid, day, close, done }: S & { eid: string; day: number }) {
  const x = useT();
  const e = p.enr.find((v) => v.id === eid);
  if (!e) return null;
  const s = svcOf(w, e.svc);
  const t = tpl(s);
  const late = lateFee(t.kind, day - w.day);
  const n = ptsOf(s);
  const d = x(rel(day, w.day));
  return (
    <Sheet title={x("לא אגיע {d}", { d })} onClose={close} foot={<><Btn v="main" big wide onClick={() => { act({ t: "cancel", pid: p.id, eid, day, role: "citizen" }); done(`${x("הודענו שלא תגיע.")} ${late ? x("ירדו {n} נקודות.", { n }) : x("{n} נקודות חזרו לסל.", { n })}`); }}>{x("להודיע שלא אגיע")}</Btn><Btn big wide onClick={close}>{x("בכל זאת אגיע")}</Btn></>}>
      <div className="col cz-sheet"><p><b>{x(t.name)}</b>, {x("{d} ב-{h}", { d, h: s.hour })}.</p>
      <p>{late ? x("זה פחות מ-48 שעות לפני, ולכן {n} הנקודות יירדו.", { n }) : x("{n} הנקודות יחזרו לסל, והמקום שלך בקבוצה נשמר.", { n })}</p></div>
    </Sheet>
  );
}
