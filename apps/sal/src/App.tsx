import { useEffect, useState } from "react";
import type { World } from "@sal-ishi/engine/types";
import { DOWS, dm, wd } from "@sal-ishi/engine/util";
import { go, useHash } from "./nav";
import { emit, release, UNDO_MS, useWorld } from "./store";
import { Finder } from "./ui/Finder";
import { enter, leave, net, seen, toAuth, users, ways } from "./link";
import { myPid } from "./me";
import { Citizen } from "./citizen/Citizen";
import { Companion } from "./companion/Companion";
import { State } from "./state/State";
import { Provider } from "./provider/Provider";
import { Manage } from "./manage/Manage";
import { HELP } from "./help";
import { Btn, Icon, Mark, Sheet } from "./ui/kit";
import { Personal } from "./ui/Personal";

/** בלי שרת נטענים נתוני התרגול. בבנייה שמחוברת לשרת (VITE_API=1) הקוד הזה לא נכלל בכלל */
const loadPractice = import.meta.env.VITE_API === "1" ? null : () => import("./practice");
type Practice = typeof import("./practice");

/** כל אדם נכנס בתפקיד שלו, ומגיע ישר לרשימת העבודה של היום */
export function App() {
  const w = useWorld();
  const h = useHash();
  const [role, ...rest] = h.split("-");
  const [local, setLocal] = useState<Practice | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loadPractice) return void enter(null, emit).then(() => setReady(true));
    void loadPractice().then((p) => {
      p.start();
      setLocal(p);
      setReady(true);
    });
  }, []);
  if (!ready) return <main className="gate"><p role="status">נכנסים...</p></main>;
  if (!net.me || !net.world) {
    // קישור אישי: קיים רק מול השרת
    const q = local ? null : new URLSearchParams(location.search);
    const token = q?.get("p");
    if (token) return <Personal token={token} auth={q!.get("a") ?? ""} done={() => { history.replaceState(null, "", location.pathname); void enter(null, emit); }} />;
    return <Login local={local} />;
  }
  return <Work w={w} local={local} role={role ?? ""} view={rest.join("-")} />;
}

function Work({ w, view, role, local }: { w: World; view: string; role: string; local: Practice | null }) {
  const [help, setHelp] = useState(false);
  const [find, setFind] = useState(false);
  const me = net.me!;
  // הגלילה של מסך הכניסה לא עוברת למסך העבודה
  // בלי להחזיר ערך: בדפדפנים חדשים scrollTo מחזיר Promise, ו-React היה מתייחס אליו כניקוי
  useEffect(() => {
    scrollTo(0, 0);
  }, []);
  // כתובת של תפקיד אחר לא מציגה את המסך שלו
  const v = role === (me.role === "ops" ? "manage" : me.role) ? view : "";
  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>לתוכן</a>
      <header className="top">
        <span className="brand"><Mark s={28} /><span>הסל האישי</span></span>
        <span className="demo" role="status">{net.offline ? (net.waiting ? `אין רשת. ${net.waiting === 1 ? "פעולה אחת שמורה" : `${net.waiting} פעולות שמורות`} במכשיר` : "אין רשת. העבודה נשמרת במכשיר") : net.waiting ? "שומר..." : net.note || (net.demo ? "נתוני תרגול" : "")}</span>
        {net.auths.all.length > 1 && <label className="auth"><span className="sr">רשות</span><select value={net.auths.cur} disabled={net.waiting > 0} onChange={(e) => void toAuth(e.target.value, emit)}>{net.auths.all.map((x) => <option key={x}>{x}</option>)}</select></label>}
        <div className="day">
          <span className="dt num">{DOWS[wd(w.day)]} {dm(w.day)}</span>
          {me.role === "companion" && <button type="button" className="ic" onClick={() => setFind(true)} aria-label="חיפוש אדם"><Icon n="Search" s={18} /></button>}
          <button type="button" className="ic" onClick={() => setHelp(true)} aria-label="נוהל עבודה ועזרה"><Icon n="CircleHelp" s={18} /></button>
          <details className="who">
            <summary aria-label={`תפריט משתמש, ${me.name}`}><Icon n="CircleUserRound" s={18} /><span>{me.name}</span></summary>
            <div>
              {local && <button type="button" onClick={(e) => { e.currentTarget.closest("details")!.open = false; release(); go(""); local.restart(); }}>להתחיל מחדש</button>}
              <button type="button" onClick={() => { release(); go(""); if (local) local.leave(); else void leave(emit); }}>יציאה</button>
            </div>
          </details>
        </div>
      </header>
      <Said />
      {net.lost.length > 0 && (
        <section className="lost" role="alert">
          <b>{net.lost.length === 1 ? "פעולה אחת לא נקלטה" : `${net.lost.length} פעולות לא נקלטו`}</b>
          <ul>{net.lost.map((x) => <li key={x.id} className="row sp wrap"><span>{x.what}. <span className="mut">{x.say}</span></span><Btn v="quiet" onClick={() => { seen(x.id); emit(); }}>הבנתי</Btn></li>)}</ul>
        </section>
      )}
      <div className="stage"><main id="main" tabIndex={-1}>
        {me.role === "citizen" ? <div className="cst"><div className="phone"><Citizen pid={myPid()} view={v} /></div></div> : me.role === "companion" ? <Companion view={v} /> : me.role === "provider" ? <Provider view={v} /> : me.role === "ops" ? <Manage view={v} /> : <State view={v} />}
      </main></div>
      {help && <Help role={me.role} close={() => setHelp(false)} />}
      {find && <Finder w={w} close={() => setFind(false)} />}
    </div>
  );
}

/** התשובה לפעולה האחרונה. הצלחה נעלמת לבד, תקלה נשארת עד שסוגרים */
function Said() {
  const [shown, setShown] = useState(net.said);
  const bad = !!net.error;
  const text = net.error || net.done;
  useEffect(() => {
    if (bad || !net.done) return;
    const t = setTimeout(() => setShown(net.said), net.undo ? UNDO_MS : 4000);
    return () => clearTimeout(t);
  }, [net.said, bad]);
  return (
    <div className="said" role={bad ? "alert" : "status"} data-bad={bad || undefined} data-undo={!!net.undo || undefined}>
      {text && shown !== net.said && <p><span>{text}</span>{net.undo && <button type="button" className="ic txt" onClick={net.undo}>לבטל</button>}<button type="button" className="ic" aria-label="לסגור" onClick={() => setShown(net.said)}><Icon n="X" s={16} /></button></p>}
    </div>
  );
}

type Entry = { id: string; title: string; sub: string; icon?: string; view?: string; door?: boolean };
function Login({ local }: { local: Practice | null }) {
  const [xs, setXs] = useState<Entry[]>([]);
  const [way, setWay] = useState({ dev: false, sso: false });
  const [busy, setBusy] = useState(false);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (local) return setXs([...local.doors(), ...local.roles().filter((r) => !local.doors().some((d) => d.title === r.title))]);
    void ways().then((x) => {
      setWay(x);
      if (x.dev) void users().then((us) => setXs(us.map((u) => ({ id: u.id, title: u.name, sub: HELP[u.role as keyof typeof HELP].name }))));
    }).catch(() => setDown(true));
  }, []);
  const pick = ({ id, view }: Entry) => {
    go(view ?? "");
    if (!local) return void enter(id, emit);
    // בניית נתוני התרגול אורכת רגע, ולכן קודם מציגים שמשהו קורה
    setBusy(true);
    setTimeout(() => local.enter(id), 30);
  };
  const card = (u: Entry) => <li key={u.title}><button type="button" disabled={busy} onClick={() => pick(u)}>{u.icon && <i className="ic6" aria-hidden><Icon n={u.icon} s={26} /></i>}<span className="t"><b>{u.title}</b><span>{u.sub}</span></span><Icon n="ChevronLeft" /></button></li>;
  return (
    <main className="gate login"><div className="in"><div><Mark s={52} /><h1>הסל האישי</h1><p role="status">{busy ? "נכנסים..." : local ? local.NOTE : xs.length ? "כניסה לסביבת הבדיקה" : "הכניסה דרך ההזדהות הארגונית"}</p></div>
      {location.search === "?in=no" && <p role="alert">ההזדהות הצליחה, אבל אין לך הרשאה למערכת. מנהל המשתמשים יכול לפתוח אותה.</p>}
      {down && <p role="alert">אין רשת, וכניסה דורשת חיבור. פעולות שעוד לא נשלחו שמורות במכשיר, ויישלחו כשתיכנסו שוב.</p>}
      {way.sso && <div><Btn v="main" onClick={() => { location.href = "/api/sso"; }}>כניסה</Btn></div>}
      {xs.some((u) => u.door) && <ul className="enter doors6">{xs.filter((u) => u.door).map(card)}</ul>}
      {xs.some((u) => u.door) ? <details className="others"><summary>עוד תפקידים</summary><ul className="enter">{xs.filter((u) => !u.door).map(card)}</ul></details> : <ul className="enter">{xs.map(card)}</ul>}</div></main>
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
