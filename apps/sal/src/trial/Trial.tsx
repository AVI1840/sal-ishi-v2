// ניסיון עם משתתפים: מסך נקי לכל תפקיד, משימות קצרות, וטופס משוב אחיד שנשמר רק במכשיר.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Citizen } from "../citizen/Citizen";
import { Companion } from "../companion/Companion";
import { HAIM } from "@sal-ishi/engine/sim";
import { SAID, saveFile } from "../files";
import { Manage } from "../manage/Manage";
import { go, within } from "../nav";
import { history, reset, undo } from "../store";
import { Btn, Icon, Mark, Sheet } from "../ui/kit";
import { list, save, wipe, type Row } from "./data";
import { ROLES, type RoleId } from "./tasks";

let began = 0;
export function Trial({ view }: { view: string }) {
  const [id, ...r] = view.split("-");
  const role = (["citizen", "companion", "manage"] as const).find((x) => x === id);
  if (id === "form") return <Form role={(["citizen", "companion", "manage"] as const).find((x) => x === r[0])} />;
  if (role) return <Clean role={role} view={r.join("-")} />;
  return <Hub />;
}

function Hub() {
  const [n, setN] = useState(list().length);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState("");
  return (
    <main className="trial">
      <header><button type="button" className="x" onClick={() => go("")} aria-label="חזרה לכניסה"><Icon n="ArrowRight" /></button><Mark s={40} /><div><h1>ניסיון עם משתתפים</h1><p>בודקים את המערכת, לא את האדם. חמש משימות, ואז משוב קצר.</p></div></header>
      <ol className="th">
        {(Object.keys(ROLES) as RoleId[]).map((k) => (
          <li key={k} className="card"><Icon n={ROLES[k].icon} s={28} /><h2>{ROLES[k].name}</h2><p>{ROLES[k].who}</p><p className="sm mut">{ROLES[k].on}</p><Btn v="main" big wide onClick={() => { reset(); began = Date.now(); go(`trial-${k}`); }}>להתחיל</Btn></li>
        ))}
      </ol>
      <section className="card pad col">
        <div className="row sp wrap"><h2>{n ? (n === 1 ? "משוב אחד נשמר במכשיר הזה" : `${n} משובים נשמרו במכשיר הזה`) : "עוד אין משובים במכשיר הזה"}</h2><div className="row wrap"><Btn icon="ClipboardPen" onClick={() => go("trial-form")}>למלא משוב בלי ניסיון</Btn>{n > 0 && <Btn icon="FileDown" onClick={() => { void saveFile("משוב-ניסיון.csv", csv(list())).then((x) => setSaid(SAID[x])); }}>קובץ לאקסל</Btn>}{n > 0 && <Btn v="quiet" onClick={() => { if (!sure) return setSure(true); wipe(); setN(0); setSure(false); }}>{sure ? "לחיצה נוספת מוחקת הכול" : "למחוק"}</Btn>}</div></div>
        <p className="mut" role="status">{said || "המשובים לא נשלחים לאף אחד. הם נשארים במכשיר עד שמורידים אותם או מוחקים."}</p>
      </section>
      <p className="sm mut">לפני שמתחילים: לומר שהכול בדוי, שאפשר להפסיק בכל רגע, ושלא מקלידים פרטים אמיתיים.</p>
    </main>
  );
}

/** המסך של התפקיד, בלי מעבר בין תפקידים ובלי כלים של הדגמה */
function Clean({ role, view }: { role: RoleId; view: string }) {
  const [o, setO] = useState(true);
  const n = history().filter((a) => a.t !== "view").length;
  if (!began) began = Date.now();
  useEffect(() => { within("trial-"); return () => within(""); }, []);
  return (
    <div className="app">
      <header className="top tr">
        <Mark s={28} /><b className="grow">ניסיון: {ROLES[role].name}</b>
        <div className="day">
          {n > 0 && <button type="button" className="undo" onClick={undo}><Icon n="Undo2" s={17} />לבטל</button>}
          <button type="button" onClick={() => setO(true)}>המשימות</button>
          <button type="button" className="fin" onClick={() => go(`trial-form-${role}`)}>סיימתי</button>
        </div>
      </header>
      <div className="stage"><main id="main" tabIndex={-1}>{role === "citizen" ? <div className="cst"><div className="phone"><Citizen pid={HAIM} /></div></div> : role === "companion" ? <Companion view={view} /> : <Manage view={view} />}</main></div>
      {o && <Sheet title={`${ROLES[role].say}`} onClose={() => setO(false)} foot={<Btn v="main" big wide onClick={() => setO(false)}>להתחיל</Btn>}><ol className="tasks">{ROLES[role].tasks.map((t) => <li key={t}>{t}</li>)}</ol><p className="sm mut" style={{ marginTop: 14 }}>אפשר לחזור לרשימה הזאת בכל רגע. אין תשובה לא נכונה.</p></Sheet>}
    </div>
  );
}

const FIX = ["המילים", "גודל האותיות", "יותר מדי על המסך", "לא מצאתי מה חיפשתי", "לא היה ברור מה קרה אחרי הלחיצה", "חסר משהו", "היה איטי"];
const HOW = [["self", "לבד"], ["help", "עם עזרה"], ["no", "לא הצליח"]] as const;
function One<V extends string>({ q, xs, v, set, hint }: { q: string; xs: readonly (readonly [V, string])[]; v: V | ""; set: (v: V) => void; hint?: string }) {
  return <div className="col" style={{ gap: 8 }} role="radiogroup" aria-label={q}><b>{q}</b>{hint && <span className="sm mut">{hint}</span>}<div className="chips">{xs.map(([k, t]) => <button type="button" role="radio" className="chip" key={k} aria-checked={v === k} onClick={() => set(k)}>{t}</button>)}</div></div>;
}
/** אותו טופס לכל התפקידים, כדי שאפשר יהיה להשוות. בלי שמות, בלי פרטים מזהים */
function Form({ role: r0 }: { role?: RoleId }) {
  const [role, setRole] = useState<RoleId | "">(r0 ?? "");
  const [done, setDone] = useState<("self" | "help" | "no" | "")[]>(["", "", "", "", ""]);
  const [ease, setEase] = useState<"" | "1" | "2" | "3" | "4" | "5">("");
  const [pt, setPt] = useState<"" | "yes" | "part" | "no">("");
  const [use, setUse] = useState<"" | "yes" | "maybe" | "no">("");
  const [fix, setFix] = useState<string[]>([]);
  const [free, setFree] = useState("");
  const [min] = useState(() => (began && r0 ? Math.max(1, Math.round((Date.now() - began) / 60000)) : 0));
  const [mins, setMins] = useState(min ? String(min) : "");
  const [end, setEnd] = useState<"" | "ok" | "mem">("");
  const top = useRef<HTMLDivElement>(null);
  const bad = /\d{5,}|@|\d{3}[- ]\d{3}/.test(free);
  const left = [!role && "תפקיד", done.some((x) => !x) && "המשימות", !ease && "כמה קל", !pt && "הנקודות", !use && "שימוש שוב"].filter(Boolean);
  if (end) return <Page><div className="done" role="status"><h1>תודה. המשוב נשמר{end === "mem" ? " עד לסגירת הדף" : " במכשיר הזה"}.</h1><p>{end === "mem" ? "הדפדפן לא מאפשר שמירה קבועה. כדאי להוריד את הקובץ עכשיו, מעמוד הניסיון." : "הוא לא נשלח לאף אחד."}</p></div><Btn v="main" big wide onClick={() => { began = 0; reset(); go("trial"); }}>לעמוד הניסיון</Btn></Page>;
  const t = role ? ROLES[role].tasks : ["משימה 1", "משימה 2", "משימה 3", "משימה 4", "משימה 5"];
  return (
    <Page>
      <div ref={top}><h1>משוב קצר</h1><p className="mut">דקה אחת. ממלאים יחד עם מי שניסה. בלי שמות ובלי פרטים מזהים.</p></div>
      <One q="מי ניסה" v={role} set={setRole} xs={(Object.keys(ROLES) as RoleId[]).map((k) => [k, ROLES[k].name] as const)} />
      <section className="col"><h2>איך הלך</h2>{t.map((x, i) => <One key={i} q={x} v={done[i]!} set={(v) => setDone(done.map((y, k) => (k === i ? v : y)))} xs={HOW} />)}</section>
      <One q="כמה זה היה קל" hint="1 קשה מאוד, 5 קל מאוד" v={ease} set={setEase} xs={(["1", "2", "3", "4", "5"] as const).map((x) => [x, x] as const)} />
      <One q={'לשאול: "מה זו נקודה בסל?" מה הייתה התשובה?'} hint="התשובה הנכונה: שקל אחד שהתוכנית משלמת, לא כסף מהכיס" v={pt} set={setPt} xs={[["yes", "הבין לבד"], ["part", "הבין אחרי הסבר"], ["no", "לא הבין"]]} />
      <One q="היית משתמש בזה שוב?" v={use} set={setUse} xs={[["yes", "כן"], ["maybe", "אולי"], ["no", "לא"]]} />
      <div className="col" style={{ gap: 8 }} role="group" aria-label="מה לתקן קודם"><b>מה לתקן קודם</b><div className="chips">{FIX.map((x) => <button type="button" key={x} className="chip" aria-pressed={fix.includes(x)} onClick={() => setFix(fix.includes(x) ? fix.filter((y) => y !== x) : [...fix, x])}>{x}</button>)}</div></div>
      <label className="col" style={{ gap: 6 }}><b>במילים שלך, אם רוצים</b><textarea value={free} onChange={(e) => setFree(e.target.value)} placeholder="מה היה טוב, מה עצר" aria-invalid={bad} />{bad && <span role="alert" className="sm" style={{ color: "var(--bad)" }}>נראה שיש כאן מספר או כתובת. צריך למחוק לפני שמירה.</span>}</label>
      <label className="col" style={{ gap: 6, maxWidth: 220 }}><b>כמה דקות לקח</b><input className="inp" type="number" min={1} value={mins} onChange={(e) => setMins(e.target.value)} /></label>
      <Btn v="main" big wide disabled={left.length > 0 || bad} onClick={() => { const ok = save({ at: new Date().toISOString().slice(0, 10), role: role as RoleId, tasks: done as Row["tasks"], ease: +ease, point: pt as Row["point"], again: use as Row["again"], fix, free: free.trim(), min: Math.max(0, Math.round(+mins || 0)) }); setEnd(ok ? "ok" : "mem"); scrollTo(0, 0); }}>לשמור</Btn>
      {left.length > 0 && <p className="sm mut" role="status">חסר: {left.join(", ")}</p>}
    </Page>
  );
}
const Page = ({ children }: { children: ReactNode }) => <main className="trial form"><header><button type="button" className="x" onClick={() => go("trial")} aria-label="חזרה לעמוד הניסיון"><Icon n="ArrowRight" /></button><Mark s={36} /></header>{children}</main>;

const W = { self: "לבד", help: "עם עזרה", no: "לא הצליח", yes: "כן", part: "אחרי הסבר", maybe: "אולי" };
export function csv(xs: Row[]): string {
  // תא שמתחיל בסימן של נוסחה מקבל גרש, כדי שאקסל לא יריץ אותו
  const c = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const head = ["תאריך", "תפקיד", "משימה 1", "משימה 2", "משימה 3", "משימה 4", "משימה 5", "קלות 1 עד 5", "הבין מה זו נקודה", "ישתמש שוב", "מה לתקן", "במילים", "דקות"];
  return "\ufeff" + [head, ...xs.map((x) => [x.at, ROLES[x.role].name, ...x.tasks.map((t) => W[t]), x.ease, W[x.point], W[x.again], x.fix.join("; "), x.free, x.min])].map((r) => r.map(c).join(",")).join("\r\n");
}
