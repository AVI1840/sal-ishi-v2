import { useState } from "react";
import { active, person, svcOf, tpl, trailing } from "./engine/core";
import { HAIM } from "./engine/sim";
import type { Action, World } from "./engine/types";
import { date, DOW, DOWS, dm, MONTHS, num, wd } from "./engine/util";
import { go, useHash } from "./nav";
import { act, history, reset, undo, useWorld } from "./store";
import { Citizen } from "./citizen/Citizen";
import { Companion } from "./companion/Companion";
import { Show } from "./show/Show";
import { State } from "./state/State";
import { Provider } from "./provider/Provider";
import { Btn, H, Icon, IMG, Sheet } from "./ui/kit";

const ROLES = [["citizen", "אזרח", "User"], ["companion", "מלווה", "HeartHandshake"], ["state", "מטה", "Landmark"], ["provider", "מפעיל", "ClipboardCheck"]] as const;

export function App() {
  const w = useWorld();
  const h = useHash();
  const [role, ...rest] = h.split("-");
  const view = rest.join("-");
  const [dock, setDock] = useState<Record<string, boolean>>({ companion: true });
  const [guide, setGuide] = useState(false);
  const n = history().filter((a) => a.t !== "view").length;
  const last = history().filter((a) => a.t !== "view").at(-1);
  if (role === "start") return <Show />;
  if (!ROLES.some((r) => r[0] === role)) return <Gate w={w} n={n} />;
  const phone = role !== "citizen" && !!dock[role!];
  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>לתוכן</a>
      <header className="top">
        <button type="button" className="brand" onClick={() => go("")}>הסל האישי</button>
        <nav className="roles" aria-label="תפקיד">{ROLES.map(([id, t, ic]) => <button type="button" key={id} aria-current={role === id ? "page" : undefined} onClick={() => go(id)}><Icon n={ic} s={17} />{t}</button>)}</nav>
        <span className="demo">{n ? "" : "הדגמה, אנשים בדויים"}</span>
        <span className="sr" role="status">{n ? said(last) : ""}</span>
        <div className="day">
          {n > 0 && <button type="button" className="undo" onClick={undo} aria-label={`לבטל: ${said(last)}`}><span>{said(last)}</span><Icon n="Undo2" s={17} /></button>}
          <span className="dt num">{DOWS[wd(w.day)]} {dm(w.day)}</span>
          <button type="button" onClick={() => act({ t: "tick", days: 1 })}>היום הבא</button>
          <button type="button" className="wkb" onClick={() => act({ t: "tick", days: 7 })}>שבוע</button>
          <button type="button" className="ic" onClick={() => setGuide(true)} aria-label="המקרה של חיים, שלב אחר שלב"><Icon n="Route" s={18} /></button>
        </div>
      </header>
      {last?.t === "tick" && w.last && <News w={w} days={last.days} />}
      <div className="stage">
        <main id="main" tabIndex={-1}>
          {role === "citizen" ? <CitizenStage w={w} /> : role === "companion" ? <Companion view={view} /> : role === "state" ? <State view={view} /> : <Provider view={view} />}
        </main>
        {phone && (
          <aside className="side" aria-label="הטלפון של חיים">
            <div className="cap"><b>הטלפון של חיים, עכשיו</b><Btn v="quiet" onClick={() => setDock({ ...dock, [role!]: false })}>להסתיר</Btn></div>
            <div className="phone"><Citizen pid={HAIM} /></div>
          </aside>
        )}
        {!phone && (role === "companion" || role === "provider") && <button type="button" className="dockb" onClick={() => setDock({ ...dock, [role!]: true })}><Icon n="Smartphone" s={18} />הטלפון של חיים</button>}
      </div>
      {guide && <Sheet title="המקרה של חיים" onClose={() => setGuide(false)} foot={<Btn icon="RotateCcw" onClick={() => { reset(); setGuide(false); go("citizen"); }}>להתחיל מהתחלה</Btn>}><Guide w={w} close={() => setGuide(false)} /></Sheet>}
    </div>
  );
}
function said(a?: Action): string {
  if (!a) return "";
  if (a.t === "tick") return a.days === 1 ? "עבר יום" : "עבר שבוע";
  const m: Partial<Record<Action["t"], string>> = { enroll: "ההרשמה נשמרה", leave: "היציאה נשמרה", cancel: "הביטול נשמר", answer: "התשובה נשמרה", callback: "בקשת השיחה נשלחה", goals: "העדכון נשמר", family: "ההרשאה עודכנה", noanswer: "הניסיון נרשם", talk: "השיחה נשמרה", dismiss: "ההמלצה ירדה", guide: "המסלול המודרך", asked: "הבקשה נספרה", propose: "ההצעה נשלחה", roll: "הנוכחות נשלחה", decide: "ההחלטה נרשמה", rules: "הכללים עודכנו" };
  return m[a.t] ?? "נשמר";
}
function News({ w, days }: { w: World; days: number }) {
  const l = w.last!;
  const [off, setOff] = useState(-1);
  if (off === w.day) return null;
  return (
    <div className="news" role="status">
      <b>{days === 1 ? "עבר יום" : "עבר שבוע"}</b>
      <span>{l.sessions ? `${num(l.came)} הגעות ב-${num(l.sessions)} מפגשים. ` : "אין מפגשים בשישי ובשבת. "}{l.notes.join(". ")}</span>
      <Btn v="quiet" onClick={() => setOff(w.day)}>לסגור</Btn>
    </div>
  );
}

function steps(w: World) {
  const h = person(w, HAIM);
  const xs = history();
  const told = xs.findIndex((a) => (a.t === "goals" && a.pid === HAIM && a.role === "citizen") || (a.t === "callback" && a.pid === HAIM));
  const talk = xs.findIndex((a) => a.t === "talk" && a.pid === HAIM && a.fixes.length > 0);
  const ok = xs.findIndex((a, i) => (a.t === "answer" && a.pid === HAIM && a.yes) || (i === talk && a.t === "talk" && a.consent === "voice"));
  const came = talk >= 0 && active(h).some((e) => e.start > 0 && trailing(e) === 0 && e.att.some((a) => a[1] === "came"));
  const dec = xs.some((a) => a.t === "decide" && a.choice !== "later");
  return [
    ["חיים מספר מה מקשה", "הוא הפסיק להגיע להתעמלות. בטלפון שלו: לספר מה קרה.", told >= 0, "citizen"],
    ["רונית מתקשרת ומציעה פתרון", "הפנייה כבר אצלה, עם מה שחיים אמר ועם מה שעבד לאחרים.", talk >= 0, `companion-today/${HAIM}`],
    ["חיים מאשר", "שום דבר לא נכנס לסל בלי הסכמה שלו.", ok >= 0, "citizen"],
    ["השבוע עובר, וחיים מגיע", "לקדם את הזמן עד המפגש הראשון. הנוכחות והנקודות מתעדכנות.", came, "citizen"],
    ["המטה מחליט לפי מה שקרה", "אותם נתונים, בלי שמות: איפה חסר, מה מחזיק, מה פותחים.", dec, "state"],
  ] as [string, string, boolean, string][];
}
function Guide({ w, close }: { w: World; close: () => void }) {
  return (
    <ol className="guide">
      {steps(w).map(([t, s, ok, to], i) => (
        <li key={t} className={ok ? "ok" : ""}><button type="button" onClick={() => { go(to); close(); }}><span className="n">{ok ? <Icon n="Check" s={16} /> : i + 1}</span><span><b>{t}</b>{ok && <span className="sr"> בוצע</span>}<small>{s}</small></span></button></li>
      ))}
    </ol>
  );
}
function CitizenStage({ w }: { w: World }) {
  return (
    <div className="cst">
      <div className="phone"><Citizen pid={HAIM} /></div>
      <div className="aside">
        <h2>המקרה של חיים</h2>
        <p className="mut">מה שקורה כאן נרשם פעם אחת ומשנה את המסך של המלווה, של המפעיל ושל המטה.</p>
        <Guide w={w} close={() => {}} />
      </div>
    </div>
  );
}

function Gate({ w, n }: { w: World; n: number }) {
  const d = date(w.day);
  const cs: [string, string, string, string][] = [["citizen", "חיים כ., 78", "זכאי. בוחר, מאשר, אומר מה קשה.", "home"], ["companion", "רונית", "מלווה 76 אנשים בפסגת זאב.", "phone"], ["state", "מטה התוכנית", "מחליט איפה לפתוח, מה לתקן, איך להרחיב.", "gym"]];
  const cnt = w.people.filter((p) => p.comp === "pz-c0").length;
  return (
    <main className="gate">
      <div className="in">
        <div><h1>הסל האישי</h1><p>מי נכנס?</p></div>
        <button type="button" className="tour" onClick={() => go("start")}><Icon n="Play" s={24} /><span><b>לבנות לחיים שבוע</b>מסלול מודרך, דקה וחצי</span></button>
        <ul>{cs.map(([id, t, s, im]) => <li key={id}><button type="button" onClick={() => go(id)}><img className="pic" src={im === "home" ? H.face : im === "phone" ? H.ronit : IMG[im]} alt="" /><span className="t"><b>{t}</b><span>{s.replace("76", String(cnt))}</span></span></button></li>)}</ul>
        <div className="more"><button type="button" onClick={() => go("provider")}>כניסת מפעיל שירות</button>{n > 0 && <button type="button" onClick={reset}>לאפס את ההדגמה</button>}<span>יום {DOW[wd(w.day)]}, {d.getUTCDate()} ב{MONTHS[d.getUTCMonth()]}. סביבת הדגמה, כל האנשים והנתונים בדויים.</span></div>
      </div>
    </main>
  );
}
