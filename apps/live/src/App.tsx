import { useEffect, useState } from "react";
import { active, person, svcOf, tpl, trailing } from "./engine/core";
import type { Action, Person, World } from "./engine/types";
import { date, DOW, DOWS, dm, MONTHS, num, wd } from "./engine/util";
import { go, useHash } from "./nav";
import { act, emit, history, isShared, reset, undo, useCalc, useWorld } from "./store";
import { enter, leave, net, REMOTE, toAuth, users, ways } from "./link";
import { myPid } from "./me";
import { Citizen } from "./citizen/Citizen";
import { Companion } from "./companion/Companion";
import { Show } from "./show/Show";
import { State } from "./state/State";
import { Provider } from "./provider/Provider";
import { Manage } from "./manage/Manage";
import { jobs } from "./engine/ops";
import { queue } from "./engine/triage";
import { needs } from "./engine/metrics";
import { HAIM, RONIT } from "./engine/sim";
import { HELP } from "./help";
import { Btn, Icon, Sheet } from "./ui/kit";

const ROLES = [["manage", "ניהול", "ListChecks"], ["companion", "מלווה", "HeartHandshake"], ["provider", "מפעיל", "ClipboardCheck"], ["citizen", "אזרח", "User"], ["state", "מטה", "Landmark"]] as const;

export function App() {
  const w = useWorld();
  const h = useHash();
  const [role, ...rest] = h.split("-");
  const view = rest.join("-");
  const [dock, setDock] = useState<Record<string, boolean>>({});
  const [guide, setGuide] = useState(false);
  const n = history().filter((a) => a.t !== "view").length;
  const last = history().filter((a) => a.t !== "view").at(-1);
  if (REMOTE) return <Online view={view} role={role ?? ""} w={w} />;
  if (role === "start") return <Show />;
  if (!ROLES.some((r) => r[0] === role)) return <Gate w={w} n={n} />;
  const phone = (role === "companion" || role === "provider") && !!dock[role!];
  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>לתוכן</a>
      <header className="top">
        <button type="button" className="brand" onClick={() => go("")}>הסל האישי</button>
        <nav className="roles" aria-label="תפקיד">{ROLES.map(([id, t, ic]) => <button type="button" key={id} aria-current={role === id ? "page" : undefined} onClick={() => go(id)}><Icon n={ic} s={17} />{t}</button>)}</nav>
        <span className="demo">{isShared() ? "מסונכרן בין מכשירים" : n ? "" : "כל האנשים בדויים"}</span>
        <span className="sr" role="status">{n ? said(last) : ""}</span>
        <div className="day">
          {n > 0 && <button type="button" className="undo" onClick={undo} aria-label={`לבטל: ${said(last)}`}><span>{said(last)}</span><Icon n="Undo2" s={17} /></button>}
          <span className="dt num">{DOWS[wd(w.day)]} {dm(w.day)}</span>
          <button type="button" onClick={() => act({ t: "tick", days: 1 })}>היום הבא</button>
          <button type="button" className="wkb" onClick={() => act({ t: "tick", days: 7 })}>שבוע</button>
          <button type="button" className="ic" onClick={() => setGuide(true)} aria-label="נוהל עבודה ועזרה"><Icon n="CircleHelp" s={18} /></button>
        </div>
      </header>
      {last?.t === "tick" && w.last && <News w={w} days={last.days} />}
      <div className="stage">
        <main id="main" tabIndex={-1}>
          {role === "citizen" ? <CitizenStage w={w} /> : role === "companion" ? <Companion view={view} /> : role === "state" ? <State view={view} /> : role === "manage" ? <Manage view={view} /> : <Provider view={view} />}
        </main>
        {phone && (
          <aside className="side" aria-label="הטלפון של חיים">
            <div className="cap"><b>הטלפון של חיים, עכשיו</b><Btn v="quiet" onClick={() => setDock({ ...dock, [role!]: false })}>להסתיר</Btn></div>
            <div className="phone"><Citizen pid={HAIM} /></div>
          </aside>
        )}
        {!phone && (role === "companion" || role === "provider") && <button type="button" className="dockb" onClick={() => setDock({ ...dock, [role!]: true })}><Icon n="Smartphone" s={18} />הטלפון של חיים</button>}
      </div>
      {guide && <Help role={(role === "manage" ? "ops" : role) as keyof typeof HELP} close={() => setGuide(false)} />}
    </div>
  );
}
/** מול השרת: כל אדם נכנס בשם שלו ורואה רק את סביבת העבודה שלו */
function Online({ w, view, role }: { w: World; view: string; role: string }) {
  const [help, setHelp] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { void enter(null, emit).then(() => setReady(true)); }, []);
  if (!ready) return <main className="gate"><p role="status">נכנסים...</p></main>;
  if (!net.me || !net.world) return <Login />;
  const me = net.me;
  const v = role === (me.role === "ops" ? "manage" : me.role) ? view : "";
  return (
    <div className="app">
      <header className="top">
        <span className="brand" style={{ display: "grid", placeItems: "center" }}>הסל האישי</span>
        <span className="demo" role="status" style={{ display: "inline" }}>{net.error || (net.waiting ? "שומר..." : net.demo ? "נתוני הדגמה" : "")}</span>
        {net.auths.all.length > 1 && <label className="auth"><span className="sr">רשות</span><select value={net.auths.cur} disabled={net.waiting > 0} onChange={(e) => void toAuth(e.target.value, emit)}>{net.auths.all.map((x) => <option key={x}>{x}</option>)}</select></label>}
        <div className="day"><span className="dt num">{DOWS[wd(w.day)]} {dm(w.day)}</span><button type="button" className="ic" onClick={() => setHelp(true)} aria-label="נוהל עבודה ועזרה"><Icon n="CircleHelp" s={18} /></button><button type="button" onClick={() => void leave(emit)}>יציאה, {me.name}</button></div>
      </header>
      <div className="stage"><main id="main" tabIndex={-1}>
        {me.role === "citizen" ? <div className="cst"><div className="phone"><Citizen pid={myPid()} /></div></div> : me.role === "companion" ? <Companion view={v} /> : me.role === "provider" ? <Provider view={v} /> : me.role === "ops" ? <Manage view={v} /> : <State view={v} />}
      </main></div>
      {help && <Help role={me.role} close={() => setHelp(false)} />}
    </div>
  );
}
function Login() {
  const [xs, setXs] = useState<{ id: string; name: string; role: string }[]>([]);
  const [way, setWay] = useState({ dev: false, sso: false });
  useEffect(() => { void ways().then((x) => { setWay(x); if (x.dev) void users().then(setXs); }).catch(() => {}); }, []);
  return (
    <main className="gate"><div className="in"><div><h1>הסל האישי</h1><p>{xs.length ? "כניסה לסביבת הבדיקה" : "הכניסה דרך ההזדהות הארגונית"}</p></div>
      {location.search === "?in=no" && <p role="alert">ההזדהות הצליחה, אבל אין לך הרשאה למערכת. מנהל המשתמשים יכול לפתוח אותה.</p>}
      {way.sso && <div><a className="btn main big" href="/api/sso">כניסה</a></div>}
      <ul className="enter">{xs.map((u) => <li key={u.id}><button type="button" onClick={() => void enter(u.id, emit)}><span className="t"><b>{u.name}</b><span>{HELP[u.role as keyof typeof HELP].name}</span></span><Icon n="ChevronLeft" /></button></li>)}</ul></div></main>
  );
}
function said(a?: Action): string {
  if (!a) return "";
  if (a.t === "tick") return a.days === 1 ? "עבר יום" : "עבר שבוע";
  const m: Partial<Record<Action["t"], string>> = { enroll: "ההרשמה נשמרה", leave: "היציאה נשמרה", cancel: "הביטול נשמר", answer: "התשובה נשמרה", callback: "בקשת השיחה נשלחה", goals: "העדכון נשמר", family: "ההרשאה עודכנה", noanswer: "הניסיון נרשם", talk: "השיחה נשמרה", dismiss: "ההמלצה ירדה", guide: "המסלול המודרך", asked: "הבקשה נספרה", propose: "ההצעה נשלחה", roll: "הנוכחות נשלחה", decide: "ההחלטה נרשמה", rules: "הכללים עודכנו", hospital: "העדכון נשמר", import: "הקובץ נקלט", assign: "השיבוץ נשמר", compadd: "המלווה נוספה", away: "ההחלפה הופעלה", back: "חזרה לעבודה", prov: "המפעיל נוסף", provdoc: "המסמך עודכן", svcadd: "הקבוצה נוספה", svcset: "הקבוצה עודכנה", nag: "התזכורת נשלחה", pay: "התשלום אושר", nbadd: "ההקמה נפתחה", nbcheck: "התנאי עודכן", nbopen: "השכונה נפתחה", welcome: "ההיכרות נשמרה", measure: "המדידה נשמרה", review: "הבחינה נשמרה", track: "המסלול עודכן", exit: "היציאה מהתוכנית נרשמה", disc: "ההנחה נרשמה", appeal: "הערר נשלח", meal: "הארוחות אושרו", contrib: "הנקודות נוספו", suggest: "ההצעה נשלחה", reqset: "ההחלטה נרשמה", sugset: "ההחלטה נרשמה", comm: "ההוצאה נרשמה", compend: "הסיום נרשם", payref: "האסמכתה נרשמה" };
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
  const h = person(w, HAIM) as Person | undefined;
  const xs = history();
  const told = xs.findIndex((a) => (a.t === "goals" && a.pid === HAIM && a.role === "citizen") || (a.t === "callback" && a.pid === HAIM));
  const talk = xs.findIndex((a) => a.t === "talk" && a.pid === HAIM && a.fixes.length > 0);
  const ok = xs.findIndex((a, i) => (a.t === "answer" && a.pid === HAIM && a.yes) || (i === talk && a.t === "talk" && a.consent === "voice"));
  const came = talk >= 0 && !!h && active(h).some((e) => e.start > 0 && trailing(e) === 0 && e.att.some((a) => a[1] === "came"));
  const dec = xs.some((a) => a.t === "decide" && a.choice !== "later");
  return [
    ["חיים מספר מה מקשה", "הוא הפסיק להגיע להתעמלות. בטלפון שלו: לספר מה קרה.", told >= 0, "citizen"],
    ["רונית מתקשרת ומציעה פתרון", "הפנייה כבר אצלה, עם מה שחיים אמר ועם מה שעבד לאחרים.", talk >= 0, `companion-today_${HAIM}`],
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

function Help({ role, close }: { role: keyof typeof HELP; close: () => void }) {
  const h = HELP[role];
  return (
    <Sheet title={`נוהל עבודה: ${h.name}`} onClose={close}>
      <div className="col" style={{ gap: 20 }}>
        {([["כל יום", h.day], ["כל שבוע", h.week]] as const).map(([t, xs]) => <section key={t} className="col" style={{ gap: 6 }}><h3>{t}</h3><ul className="facts">{xs.map((x) => <li key={x}><Icon n="Check" s={18} /><span>{x}</span></li>)}</ul></section>)}
        <section className="col" style={{ gap: 6 }}><h3>מה עושים אם</h3><dl>{h.ifs.map(([q, a]) => <div key={q} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}><dt><b>{q}</b></dt><dd className="mut">{a}</dd></div>)}</dl></section>
      </div>
    </Sheet>
  );
}

/** כניסה לפי תפקיד. כל שורה אומרת מה מחכה שם עכשיו */
function Gate({ w, n }: { w: World; n: number }) {
  const d = date(w.day);
  const c = useCalc((x) => ({ ops: jobs(x).filter((j) => j.when === 0 && j.sent === undefined).length, comp: queue(x, RONIT).filter((i) => i.due <= x.day).length, st: needs(x).length, ses: x.services.filter((s) => s.nb === "pz" && !s.status && s.opened <= x.day && s.days.includes(wd(x.day))).length }));
  const xs: [string, string, string, string, string][] = [
    ["manage", "ניהול ותפעול", "רכזי שכונות. קליטה, צוות, מפעילים, תשלומים, הקמה.", "ListChecks", `${c.ops} דברים להיום`],
    ["companion", "מלווה", "רונית, פסגת זאב. למי להתקשר היום ומה להציע.", "HeartHandshake", `${c.comp} פניות להיום`],
    ["provider", "מפעיל שירות", "נוכחות ותשלום, בלי מידע אישי.", "ClipboardCheck", `${c.ses} מפגשים היום`],
    ["citizen", "אזרח", "חיים, 78. בוחר, מאשר, אומר מה קשה.", "User", ""],
    ["state", "מטה", "איפה חסר, מה עובד, איך מרחיבים.", "Landmark", c.st ? `${c.st} החלטות פתוחות` : ""],
  ];
  return (
    <main className="gate">
      <div className="in">
        <div><h1>הסל האישי</h1><p>יום {DOW[wd(w.day)]}, {d.getUTCDate()} ב{MONTHS[d.getUTCMonth()]}</p></div>
        <ul className="enter">{xs.map(([id, t, s, ic, k]) => <li key={id}><button type="button" onClick={() => go(id)}><span className="ji"><Icon n={ic} s={24} /></span><span className="t"><b>{t}</b><span>{s}</span></span>{k && <span className="k num">{k}</span>}<Icon n="ChevronLeft" /></button></li>)}</ul>
        <div className="more"><button type="button" onClick={() => go("start")}>היכרות מודרכת, דקה וחצי</button>{n > 0 && <button type="button" onClick={reset}>לאפס את הנתונים</button>}<span>כל האנשים, המפעילים והנתונים כאן בדויים.</span></div>
      </div>
    </main>
  );
}
