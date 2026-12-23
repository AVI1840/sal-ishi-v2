import { useEffect, useRef, useState } from "react";
import type { World } from "@sal-ishi/engine/types";
import { DOWS, dm, wd } from "@sal-ishi/engine/util";
import { go, useHash } from "./nav";
import { boot, door, emit, restart, signIn, signOut, useWorld } from "./store";
import { net, REMOTE, toAuth } from "./link";
import { myPid } from "./me";
import { Citizen } from "./citizen/Citizen";
import { Companion } from "./companion/Companion";
import { State } from "./state/State";
import { Provider } from "./provider/Provider";
import { Manage } from "./manage/Manage";
import { HELP } from "./help";
import { Btn, Icon, Sheet } from "./ui/kit";

/** כל אדם נכנס בשם שלו, ומגיע ישר לעבודה של היום. אותו מסך מול השרת ובגרסת הקישור */
export function App() {
  const w = useWorld();
  const [base, ...rest] = useHash().split("-");
  const [ready, setReady] = useState(false);
  useEffect(() => { void boot().finally(() => setReady(true)); }, []);
  if (!ready) return <main className="gate"><p role="status">נכנסים...</p></main>;
  if (!net.me || !net.world) return <Door />;
  // כתובת של מסך בתפקיד אחר מובילה לעבודה של היום בתפקיד הזה
  return <Work w={w} view={base === (net.me.role === "ops" ? "manage" : net.me.role) ? rest.join("-") : ""} />;
}
function Work({ w, view }: { w: World; view: string }) {
  const [help, setHelp] = useState(false);
  const me = net.me!;
  // הרשימה בכניסה נגללת, והמסך שאחריה מתחיל מלמעלה
  useEffect(() => { scrollTo(0, 0); }, [me.id]);
  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>לתוכן</a>
      <header className="top">
        <span className="brand">הסל האישי</span>
        {net.demo && <span className="demo">נתוני תרגול</span>}
        <span className="say" role="status">{net.error || (net.waiting ? "שומר..." : "")}</span>
        {net.auths.all.length > 1 && <label className="auth"><span className="sr">רשות</span><select value={net.auths.cur} disabled={net.waiting > 0} onChange={(e) => void toAuth(e.target.value, emit)}>{net.auths.all.map((x) => <option key={x}>{x}</option>)}</select></label>}
        <div className="day">
          <span className="dt num">{DOWS[wd(w.day)]} {dm(w.day)}</span>
          <button type="button" className="ic" onClick={() => setHelp(true)} aria-label="נוהל עבודה ועזרה"><Icon n="CircleHelp" s={18} /></button>
          <Menu name={me.name} />
        </div>
      </header>
      <div className="stage"><main id="main" tabIndex={-1}>
        {me.role === "citizen" ? <Citizen pid={myPid()} /> : me.role === "companion" ? <Companion view={view} /> : me.role === "provider" ? <Provider view={view} /> : me.role === "ops" ? <Manage view={view} /> : <State view={view} />}
      </main></div>
      {help && <Help role={me.role} close={() => setHelp(false)} />}
    </div>
  );
}
/** תפריט המשתמש: יציאה, ובגרסת הקישור גם התחלה מחדש */
function Menu({ name }: { name: string }) {
  const [on, setOn] = useState(false);
  const [sure, setSure] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOn(false); };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", out);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", out); };
  }, [on]);
  const exit = () => { go(""); void signOut(); };
  return (
    <div className="um" ref={ref}>
      <button type="button" aria-expanded={on} aria-label={`תפריט משתמש, ${name}`} onClick={() => setOn(!on)}><Icon n="User" s={17} /><span className="nm">{name}</span><Icon n="ChevronDown" s={16} /></button>
      {on && <div className="pop"><b>{name}</b>{!REMOTE && <button type="button" onClick={() => { setOn(false); setSure(true); }}><Icon n="RotateCcw" s={18} />להתחיל מחדש</button>}<button type="button" onClick={exit}><Icon n="LogOut" s={18} />יציאה</button></div>}
      {sure && <Sheet title="להתחיל מחדש?" onClose={() => setSure(false)} foot={<><Btn v="main" onClick={() => { setSure(false); go(""); restart(); }}>להתחיל מחדש</Btn><Btn onClick={() => setSure(false)}>לבטל</Btn></>}><p>כל מה שנרשם בדפדפן הזה, בכל התפקידים, יימחק. נתוני התרגול יחזרו ליום הפתיחה.</p></Sheet>}
    </div>
  );
}
function Door() {
  const [x, setX] = useState<Awaited<ReturnType<typeof door>> | null>(null);
  useEffect(() => { void door().then(setX).catch(() => setX({ users: [], sso: false })); }, []);
  if (!x) return <main className="gate"><p role="status">נכנסים...</p></main>;
  return (
    <main className="gate"><div className="in">
      <div><h1>הסל האישי</h1><p>{x.users.length ? "נתוני תרגול. כל האנשים בדויים. בחירת משתמש לכניסה:" : "הכניסה דרך ההזדהות הארגונית"}</p></div>
      {location.search === "?in=no" && <p role="alert">ההזדהות הצליחה, אבל אין לך הרשאה למערכת. מנהל המשתמשים יכול לפתוח אותה.</p>}
      {x.sso && <div><a className="btn main big" href="/api/sso">כניסה</a></div>}
      <ul className="enter">{x.users.map((u) => <li key={u.id}><button type="button" onClick={() => { go(""); void signIn(u.id); }}><span className="t"><b>{u.name}</b><span>{HELP[u.role as keyof typeof HELP].name}</span></span><Icon n="ChevronLeft" /></button></li>)}</ul>
    </div></main>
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
