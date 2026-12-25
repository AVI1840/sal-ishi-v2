import { useState, type ReactNode } from "react";
import { session } from "@sal-ishi/engine/attendance";
import { Drill, type Spot } from "./Drill";
import { everyone, full, live, recorded, tpl } from "@sal-ishi/engine/core";
import { reqs, sugs } from "@sal-ishi/engine/policy";
import { canRecord } from "@sal-ishi/engine/access";
import { refuse } from "@sal-ishi/engine/checks";
import { gaps, seesPay, jobs, payBlock, payments, roster, team, type Job, type PayRow } from "@sal-ishi/engine/ops";
import { budget } from "@sal-ishi/engine/budget";
import { roleName } from "@sal-ishi/engine/names";
import { REPORTS, CODEBOOK, csv } from "@sal-ishi/engine/reports";
import { CLOSED, CLOSES, ready } from "@sal-ishi/engine/fit";
import type { CaseEnd, Check, World } from "@sal-ishi/engine/types";
import { DOW, date, dm, monthEnd, monthName, MONTHS, monthStart, num, pct, rel, wd } from "@sal-ishi/engine/util";
import { runs } from "@sal-ishi/engine/core";
import { SAID, saveFile } from "../files";
import { go } from "../nav";
import { act, useCalc, useWorld } from "../store";
import { Attendance } from "../ui/Attendance";
import { Btn, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Shell } from "../ui/Shell";
import { Intake } from "./Intake";
import { Launch } from "./Launch";
import { Services } from "./Services";
import { Suppliers } from "./Suppliers";
import { Backstage } from "../state/Backstage";
import { Asks } from "./Asks";
import { Team } from "./Team";
import { Users } from "./Users";
import { net } from "../link";

const TABS = ["today", "asks", "intake", "team", "services", "sups", "pay", "launch", "reports", "back", "users"];
/** מה פתוח למי שמחובר. בהדגמה הכול פתוח, חוץ מניהול המשתמשים שקיים רק בשרת */
function tabs(): string[] {
  const m = net.me;
  if (!m) return TABS.slice(0, -1);
  const one = !m.hq && !m.nbs?.length && (m.fin || m.prof || m.admin);
  return TABS.filter((t) => (t === "users" ? m.admin : t === "back" ? !!m.hq : !one || (m.fin && t === "pay") || (m.prof && t === "asks")));
}

/** ניהול ותפעול: מה דורש טיפול היום, ומי עושה אותו */
export function Manage({ view }: { view: string }) {
  const w = useWorld();
  const [v0, sub] = view.split("_") as [string, string | undefined];
  const mine = tabs();
  const v = mine.includes(v0) ? v0 : mine[0]!;
  const nb = sub && w.nbs.some((n) => n.id === sub) ? sub : undefined;
  const n = useCalc((x) => jobs(x).filter((j) => j.when === 0 && j.sent === undefined).length);
  const k = useCalc((x) => reqs(x).length + sugs(x).length);
  return (
    <Shell base="manage" cur={v} who={{ name: net.me?.name ?? "ניהול ותפעול", role: net.me && roleName(net.me) !== net.me.name ? roleName(net.me) : "", first: net.me?.name ?? "נ", last: "" }}
      items={([["today", "היום", "ListChecks", n || undefined], ["asks", "בקשות", "Inbox", k || undefined], ["intake", "קליטה", "UserPlus"], ["team", "צוות ועומס", "Users"], ["services", "שירותים", "Store"], ["sups", "ניהול ספקים", "Handshake"], ["pay", "תשלומים", "Receipt"], ["launch", "הקמה", "Rocket"], ["reports", "תמונה ודוחות", "FileDown"], ["back", "מאחורי הקלעים", "SlidersHorizontal"], ["users", "משתמשים", "KeyRound"]] as [string, string, string, number?][]).filter((x) => mine.includes(x[0]))}
      foot="כל פעולה כאן נרשמת ביומן, עם שם ותאריך.">
      {v === "users" ? <Users w={w} /> : v === "asks" ? <Asks w={w} nb={nb} /> : v === "intake" ? <Intake w={w} nb={nb} /> : v === "team" ? <Team w={w} nb={nb} /> : v === "back" ? <Backstage w={w} tab={sub ?? "agents"} can={false} to={(t) => go(`manage-back_${t}`)} /> : v === "sups" ? <Suppliers w={w} can /> : v === "services" ? <Services w={w} nb={nb} prov={sub === "prov"} cat={sub === "cat"} /> : v === "pay" ? <Pay w={w} /> : v === "launch" ? <Launch w={w} nb={nb} /> : v === "reports" ? <Reports w={w} /> : <Today w={w} nb={nb} />}
    </Shell>
  );
}

/** בחירת שכונה, אותו רכיב בכל המסכים */
export function Pick({ w, base, nb, all = true, setup = false }: { w: World; base: string; nb?: string; all?: boolean; setup?: boolean }) {
  const xs = setup ? w.nbs : live(w);
  return (
    <div className="chips pick" role="group" aria-label="שכונה">
      {all && <button type="button" className="chip" aria-pressed={!nb} onClick={() => go(`manage-${base}`)}>הכול</button>}
      {xs.map((n) => <button type="button" className="chip" key={n.id} aria-pressed={nb === n.id} onClick={() => go(`manage-${base}_${n.id}`)}>{n.setup ? `${n.name}, בהקמה` : n.name}</button>)}
    </div>
  );
}

const IC: Record<Job["kind"], string> = { req: "Inbox", sug: "Lightbulb", price: "Tag", fund: "Wallet", back: "Undo2", gap: "ClipboardX", assign: "UserPlus", late: "Clock", load: "Users", doc: "FileWarning", empty: "Armchair", pay: "Receipt", setup: "Rocket", measure: "Ruler", case: "TriangleAlert", order: "PackageOpen", verify: "UserSearch", fix: "PencilLine" };
function Today({ w, nb }: { w: World; nb?: string }) {
  const js = useCalc((x) => jobs(x, nb), [nb]);
  const d = useCalc((x) => {
    const by = roster(x);
    const td = x.services.filter((s) => (!nb || s.nb === nb) && runs(x, s) && s.days.includes(wd(x.day)) && by.has(s.id));
    const t = team(x, nb);
    return { ses: td.length, people: td.reduce((a, s) => a + s.taken, 0), rep: td.filter((s) => by.get(s.id)!.some((r) => recorded(r.e, x.day))).length, open: t.reduce((a, c) => a + c.open, 0), late: t.reduce((a, c) => a + c.late, 0), away: t.filter((c) => c.c.away).length, staff: t.length };
  }, [nb]);
  const [roll, setRoll] = useState<Job | null>(null);
  const now = js.filter((j) => j.when === 0 && j.sent === undefined);
  const wait = js.filter((j) => j.sent !== undefined);
  const week = js.filter((j) => j.when === 1 && j.sent === undefined);
  return (
    <div className="page">
      <div className="row sp wrap"><div><p className="mut">יום {DOW[wd(w.day)]}, {date(w.day).getUTCDate()} ב{MONTHS[date(w.day).getUTCMonth()]}</p><h1>{now.length ? (now.length === 1 ? "דבר אחד לטפל בו היום" : `${now.length} דברים לטפל בהם היום`) : "אין מה לטפל היום"}</h1></div></div>
      <Pick w={w} base="today" nb={nb} />
      <dl className="kp">
        <div><dt>מפגשים היום</dt><dd className="num">{num(d.ses)}<small>{num(d.people)} אנשים רשומים</small></dd></div>
        <div><dt>דיווחו נוכחות</dt><dd className="num">{d.ses ? `${d.rep}/${d.ses}` : "0"}<small>עד סוף היום</small></dd></div>
        <div><dt>פניות אצל המלוות</dt><dd className="num">{num(d.open)}<small>{d.late ? `${num(d.late)} עברו את המועד` : "אין איחורים"}</small></dd></div>
        <div><dt>צוות ליווי</dt><dd className="num">{d.staff - d.away}/{d.staff}<small>{d.away ? "עם מחליפה למי שנעדרת" : "כולן בעבודה"}</small></dd></div>
      </dl>
      <List title="היום" js={now} roll={setRoll} empty="כל מה שדחוף טופל." />
      {wait.length > 0 && <List title="מחכה לתשובה" js={wait} roll={setRoll} />}
      <List title="השבוע" js={week} roll={setRoll} empty="אין משימות לשבוע הזה." />
      {roll && <LateRoll w={w} j={roll} close={() => setRoll(null)} />}
    </div>
  );
}
function List({ title, js, roll, empty }: { title: string; js: Job[]; roll: (j: Job) => void; empty?: string }) {
  const [all, setAll] = useState(false);
  const xs = all ? js : js.slice(0, 7);
  const [c, shut] = useState<Job | null>(null);
  const [fix, setFix] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const w = useWorld();
  return (
    <section className="col">
      <h2>{title}{js.length > 0 && <span className="mut num"> {js.length}</span>}</h2>
      {js.length ? (
        <ul className="card jobs">
          {xs.map((j) => (
            <li key={j.key}>
              <span className={`ji ${j.when === 0 ? "r" : ""}`}><Icon n={IC[j.kind]} /></span>
              <div><b>{j.title}</b><p className="mut">{j.why}{j.sent !== undefined ? ` תזכורת נשלחה ${rel(j.sent, w.day)}.` : ""}</p></div>
              <div className="row wrap ja">
                {j.case && <Btn v="main" onClick={() => shut(j)}>לטפל ולסגור</Btn>}
                {j.ask && <Btn v="main" onClick={() => setFix(j.ask!)}>לאשר או לדחות</Btn>}
                {j.check && <Btn v="main" onClick={() => setCheck(j.check!)}>להכריע</Btn>}
                {j.at && <Btn onClick={() => act({ t: "deliver", ...j.at!, role: "ops" })}>סופק</Btn>}
                {j.kind === "gap" && <Btn onClick={() => roll(j)}>לרשום במקומם</Btn>}
                {j.nag && j.sent === undefined && <Btn v="main" onClick={() => act({ t: "nag", key: j.key, ...j.nag! })}>{j.kind === "gap" || j.kind === "order" ? "לשלוח תזכורת" : "לבקש מסמך"}</Btn>}
                {j.go && <Btn v={j.nag ? "line" : "main"} onClick={() => go(`manage-${j.go}`)}>{j.goText}</Btn>}
              </div>
            </li>
          ))}
        </ul>
      ) : empty && <p className="mut">{empty}</p>}
      {c && <Shut j={c} close={() => shut(null)} />}
      {fix && <Fix w={w} id={fix} close={() => setFix(null)} />}
      {check && <Settle w={w} x={check} close={() => setCheck(null)} />}
      {js.length > 7 && <div><Btn v="quiet" onClick={() => setAll(!all)}>{all ? "פחות" : `עוד ${js.length - 7}`}</Btn></div>}
    </section>
  );
}
/** אי התאמה באימות: מה אמרו, מה רשום, ושתי הכרעות עם נימוק */
function Settle({ w, x, close }: { w: World; x: Check; close: () => void }) {
  const [why, setWhy] = useState("");
  const s = w.services.find((y) => y.id === x.svc)!;
  const r = session(w, x.svc, x.day);
  const p = everyone(w).find((y) => y.id === x.pid);
  const name = (id: string) => w.staff?.[id] ?? id;
  const set = (res: "stands" | "removed") => { act({ t: "verifyset", pid: x.pid, eid: x.eid, svc: x.svc, day: x.day, res, why: why.trim() }); close(); };
  return (
    <Sheet title={`אימות: ${tpl(s).name}, ${dm(x.day)}`} onClose={close} foot={<div className="row wrap"><Btn v="main" disabled={!why.trim()} onClick={() => set("stands")}>ההגעה נכונה</Btn><Btn disabled={!why.trim()} onClick={() => set("removed")}>להסיר את ההגעה</Btn></div>}>
      <div className="col">
        <p><b>{p ? full(p) : "אדם ברשימה"}</b> רשום כמי שהגיע. לפי {name(x.by)}, {dm(x.at)}, לא היה שם.</p>
        {r && r.log.length > 0 && <p>את המפגש דיווח: <b>{name(r.log[0]!.by)}</b>. בחדר {r.n}, מהם {r.came.length} רשומים.</p>}
        <p className="mut sm">עד להכרעה המפגש לא משולם. אם ההגעה מוסרת, הנקודות חוזרות לאדם.</p>
        <label className="col"><span>מה נבדק</span><input type="text" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="למשל: שיחה עם המפעיל" /></label>
      </div>
    </Sheet>
  );
}
/** בקשת תיקון: לפני, אחרי והסיבה. דחייה מחייבת סיבה, והמפעיל רואה אותה */
function Fix({ w, id, close }: { w: World; id: string; close: () => void }) {
  const [why, setWhy] = useState("");
  const x = w.ops.asks?.find((a) => a.id === id);
  if (!x) return null;
  const s = w.services.find((y) => y.id === x.svc)!;
  const r = session(w, x.svc, x.day);
  const before = new Set(r?.came ?? []), after = new Set(x.came);
  const name = new Map(everyone(w).flatMap((p) => p.enr.map((e) => [e.id, full(p)] as const)));
  const list = (ids: string[]) => ids.map((e) => name.get(e) ?? "").join(", ");
  const added = x.came.filter((e) => !before.has(e)), removed = [...before].filter((e) => !after.has(e));
  const no = net.me ? refuse(w, { t: "fixset", id, ok: true, why: "" }, net.me) : null;
  const set = (ok: boolean) => { act({ t: "fixset", id, ok, why }); close(); };
  return (
    <Sheet title={`${tpl(s).name}, ${dm(x.day)}`} onClose={close} foot={<div className="row wrap"><Btn v="main" big disabled={!!no} onClick={() => set(true)}>לאשר את התיקון</Btn><Btn big disabled={!why.trim()} onClick={() => set(false)}>לדחות</Btn></div>}>
      <div className="col">
        <p><b>{s.provider}:</b> {x.why}</p>
        <table className="tb"><thead><tr><th /><th>רשום עכשיו</th><th>מבקשים</th></tr></thead><tbody>
          <tr><th scope="row">בחדר</th><td className="num">{r ? r.n : "לא דווח"}</td><td className="num">{x.n}</td></tr>
          <tr><th scope="row">הגיעו</th><td className="num">{r ? r.came.length : "-"}</td><td className="num">{x.came.length}</td></tr>
          <tr><th scope="row">אורחים</th><td className="num">{r ? r.guests : "-"}</td><td className="num">{x.guests}</td></tr>
        </tbody></table>
        {added.length > 0 && <p><Tag tone="green">מתווספים</Tag> {list(added)}</p>}
        {removed.length > 0 && <p><Tag tone="red">יורדים</Tag> {list(removed)}</p>}
        {no && <p role="alert"><b>{no}</b></p>}
        <label className="col" style={{ gap: 6 }}><b>אם דוחים, למה</b><input type="text" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} /></label>
      </div>
    </Sheet>
  );
}
/** סגירת תלונה או אירוע: מה נעשה, מתוך רשימה */
function Shut({ j, close }: { j: Job; close: () => void }) {
  const [r, setR] = useState<CaseEnd | null>(null);
  return (
    <Sheet title={j.title} onClose={close} foot={<Btn v="main" big wide disabled={!r} onClick={() => { act({ t: "caseset", id: j.case!, res: r! }); close(); }}>לסגור את האירוע</Btn>}>
      <div className="col"><p>{j.why}</p><div className="col" role="radiogroup" aria-label="מה נעשה" style={{ gap: 8 }}>{CLOSES.map((k) => <button type="button" role="radio" key={k} aria-checked={r === k} className="opt" onClick={() => setR(k)}><i className="k">{r === k && <Icon n="Check" s={14} />}</i><b>{CLOSED[k]}</b></button>)}</div></div>
    </Sheet>
  );
}
function LateRoll({ w, j, close }: { w: World; j: Job; close: () => void }) {
  const s = w.services.find((x) => x.id === j.svc)!;
  return (
    <Sheet title={`${tpl(s).name}, ${dm(j.day!)}`} onClose={close}>
      <p className="mut" style={{ marginBottom: 12 }}>רושמים לפי שיחה עם {s.provider}.</p>
      <Attendance w={w} svc={s.id} day={j.day!} mode="ops" done={close} />
    </Sheet>
  );
}

function Pay({ w }: { w: World }) {
  const cur = monthStart(w.day);
  const prev = monthStart(cur - 1);
  const [m, setM] = useState(prev);
  const rows = useCalc((x) => payments(x, m), [m]);
  const plan = useCalc((x) => budget(x, m), [m]);
  const carried = rows.reduce((a, r) => a + r.adj.reduce((b, x) => b + x.sum, 0), 0);
  const stopped = rows.reduce((a, r) => a + r.held.length, 0);
  const closed = monthEnd(m) <= w.day;
  const [o, setO] = useState<string | null>(null);
  const [bulk, setBulk] = useState("");
  const [ask, setAsk] = useState<PayRow | null>(null);
  const [spot, setSpot] = useState<{ prov: string; at: Spot } | null>(null);
  const look = spot && rows.find((r) => r.prov === spot.prov);
  const wait = rows.filter((r) => !r.paid || r.paid.st === "failed");
  const off = rows.reduce((a, r) => a + r.relief, 0);
  const sees = seesPay(w);
  // הסיבה מגיעה מאותו כלל שהאישור עצמו יעבור
  const why = (r: PayRow) => (net.me ? refuse(w, { t: "approve", month: r.month, prov: r.prov, sum: r.due }, net.me) : null);
  const okNow = wait.filter((r) => !why(r));
  const tot = rows.reduce((a, r) => a + r.sum, 0);
  const one = (r: PayRow) => act({ t: "approve", month: r.month, prov: r.prov, sum: r.due });
  const all = () => {
    const no = wait.filter((r) => why(r)).map((r) => `${r.prov}: ${why(r)}`);
    okNow.forEach(one);
    setBulk(`אושרו ${okNow.length}.${no.length ? ` לא אושרו ${no.length}. ${no.join(". ")}` : ""}`);
  };
  return (
    <div className="page">
      <div className="row sp wrap">
        <div><h1>{!sees ? `תשלומי ${monthName(m)}` : closed ? (wait.length ? `${wait.length === 1 ? "מפעיל אחד מחכה" : `${wait.length} מפעילים מחכים`} לאישור` : `כל התשלומים של ${monthName(m)} אושרו`) : `${monthName(m)} עוד פתוח`}</h1><p className="mut">הסכום נבנה מהנוכחות שדווחה. מפגש בלי דיווח לא משולם.{!sees && " אישור התשלומים נעשה בבקרה הכספית."}</p></div>
        <div className="chips" role="group" aria-label="חודש">{[prev, cur].map((x) => <button type="button" className="chip" key={x} aria-pressed={m === x} onClick={() => { setM(x); setBulk(""); }}>{monthName(x)}</button>)}</div>
      </div>
      <dl className="kp">
        <div><dt>סך הכול</dt><dd className="num">{num(tot)} ₪<small>{off ? `${num(off)} ₪ מתוכם מתקציב הקהילה, על הנחות` : `${rows.length} מפעילים`}</small></dd></div>
        {sees && <div><dt>אושר</dt><dd className="num">{num(rows.reduce((a, r) => a + (r.paid?.sum ?? 0), 0))} ₪<small>{rows.length - wait.length} מפעילים</small></dd></div>}
        <div><dt>חריגים</dt><dd className="num">{rows.reduce((a, r) => a + r.gaps, 0)}<small>מפגשים בלי דיווח{stopped ? `, ${stopped} בבדיקת אימות` : ""}</small></dd></div>
        <div><dt>עלות להגעה</dt><dd className="num">{num(tot / Math.max(1, rows.reduce((a, r) => a + r.came, 0)))} ₪<small>ממוצע לכל השירותים</small></dd></div>
      </dl>
      <div className="card pad xs" role="region" aria-label="תקציב מול ביצוע">
        <table className="tb"><thead><tr><th>תקציב מול ביצוע, {monthName(m)}</th><th>תקרה</th><th>ביצוע</th><th>ניצול</th></tr></thead><tbody>
          {([["הסל האישי", plan.services], ["תקציב הקהילה", plan.community]] as const).map(([name, x]) => <tr key={name}><th scope="row">{name}</th><td className="num">{num(x.plan)} ₪</td><td className="num">{num(x.actual)} ₪</td><td className="num">{pct(x.actual / Math.max(1, x.plan))}</td></tr>)}
        </tbody></table>
        <p className="mut sm">{num(plan.people)} משתתפים{plan.joined ? `, מהם ${num(plan.joined)} הצטרפו במהלך החודש. התקרה שלהם מלאה, והשימוש חלקי.` : "."}{carried ? ` תיקונים מחודשים קודמים בחשבון הזה: ${num(carried)} ₪.` : " אין תיקונים מחודשים קודמים."}{!closed && " החודש עוד לא נגמר."}</p>
      </div>
      {sees && okNow.length > 1 && <div><Btn v="main" onClick={all}>לאשר את {okNow.length} המפעילים בלי חריגים</Btn></div>}
      {bulk && <p role="status" className="card pad">{bulk}</p>}
      <div className="card xs"><table className="tb"><thead><tr><th>מפעיל</th><th className="hide-m">מפגשים</th><th>הגעות</th><th className="hide-m">אי הגעות</th><th>לתשלום</th><th>מצב</th></tr></thead><tbody>
        {rows.map((r) => <PayLine key={r.prov} sees={sees} w={w} r={r} why={why(r)} closed={closed} open={o === r.prov} show={() => setO(r.prov)} toggle={() => setO(o === r.prov ? null : r.prov)} confirm={() => setAsk(r)} look={(at) => setSpot({ prov: r.prov, at })} />)}
      </tbody></table></div>
      {sees && <div className="row wrap"><Save name={`תשלומים-${monthName(m)}`} make={() => csv(REPORTS.find((r) => r.id === "payments")!.rows(w, { month: m }))}>קובץ לחשבות</Save><Save name={`כספים-${monthName(m)}`} make={() => csv(REPORTS.find((r) => r.id === "finance")!.rows(w, { month: m }))}>קובץ לכספים</Save><span className="sm mut">אישור כאן אומר שהסכום נבדק. הכסף עובר במערכת הכספים, ומשתמש אחר רושם כאן את האסמכתה.</span></div>}
      {look && <Drill key={`${look.month}|${look.prov}`} w={w} r={look} at={spot!.at} close={() => setSpot(null)} />}
      {ask && <Sheet title="לאשר תשלום" onClose={() => setAsk(null)} foot={<Btn v="main" big wide onClick={() => { one(ask); setAsk(null); }}>לאשר {num(ask.due)} ₪</Btn>}>
        <p>{ask.prov}, {monthName(ask.month)}: {num(ask.due)} ₪ על {num(ask.sessions)} מפגשים. אחרי האישור החשבון לא משתנה.</p>
      </Sheet>}
    </div>
  );
}
function PayLine({ w, r, why, closed, open, show, toggle, confirm, sees, look }: { look: (at: Spot) => void; sees: boolean; w: World; r: PayRow; why: string | null; closed: boolean; open: boolean; show: () => void; toggle: () => void; confirm: () => void }) {
  const b = payBlock(r, closed);
  const gap = r.lines.find((l) => l.gaps);
  const [ref, setRef] = useState("");
  const [said, setSaid] = useState("");
  const back = r.paid?.st === "failed";
  const approved = !!r.paid && !back;
  const nbName = (id: string) => w.nbs.find((n) => n.id === id)?.name ?? "";
  const svcName = (id: string) => { const s = w.services.find((x) => x.id === id); return s ? `${tpl(s).name}, ${nbName(s.nb)}` : ""; };
  const pad = { padding: "10px 12px 0" };
  return (
    <>
      <tr><td><button type="button" className="lnk" aria-expanded={open} onClick={toggle}>{r.prov}</button></td><td className="num hide-m">{num(r.sessions)}</td><td className="num">{num(r.came)}</td><td className="num hide-m">{num(r.missed)}</td><td className="num"><button type="button" className="lnk num" aria-label={`${num(r.due)} ₪, פירוק הסכום של ${r.prov}`} onClick={() => look({})}><b>{num(r.due)}</b></button></td>
        <td><div className="row wrap">{approved ? <Tag tone={r.paid!.st === "paid" ? "green" : "blue"}>{r.paid!.st === "paid" ? "שולם" : `אושר ${dm(r.paid!.day)}`}</Tag> : <>
          {b && <Tag tone={closed ? "red" : ""}>{b}</Tag>}{!sees ? !b && "דווח" : <Btn onClick={() => { if (why) { setSaid(why); show(); } else confirm(); }}>{back ? "לאשר שוב" : "לאשר"}</Btn>}</>}</div></td></tr>
      {open && <tr className="sub"><td colSpan={6}>
        {said && why && !approved && <p style={pad} role="alert"><b>אי אפשר לאשר: {why}</b></p>}
        <table className="tb"><tbody>{r.lines.map((l) => <tr key={l.s.id}><td><button type="button" className="lnk" onClick={() => look({ svc: l.s.id })}>{tpl(l.s).name}, {nbName(l.s.nb)}</button></td><td className="num hide-m">{l.sessions} מפגשים</td><td className="num">{num(l.came)} הגעות</td><td className="num">{num(l.sum)} ₪</td><td>{l.gaps ? <Tag tone="red">{l.gaps} בלי דיווח</Tag> : ""}</td></tr>)}
          {r.adj.map((x) => <tr key={x.id}><td colSpan={3}>תיקון מ{monthName(x.month)}{x.svc ? `: ${svcName(x.svc)}, ${dm(x.day)}` : ": יתרה שעברה"}</td><td className="num">{num(x.sum)} ₪</td><td /></tr>)}
        </tbody></table>
        {r.excluded > 0 && <p style={pad}>{num(r.excluded)} ₪ על {r.outside.length === 1 ? "מפגש אחד" : `${r.outside.length} מפגשים`} מחוץ לתקופת ההסכם לא נכנסים לתשלום: {r.outside.map((x) => dm(x.day)).join(", ")}.</p>}
        {gap && closed && !approved && <FixGap w={w} svc={gap.s.id} month={r.month} look={look} />}
        {r.held.length > 0 && <p style={pad}><Tag tone="red">בבדיקה</Tag> {num(r.held.reduce((a, x) => a + x.sum, 0))} ₪ מעוכבים עד להכרעה באימות: {r.held.map((x) => `${svcName(x.svc)}, ${dm(x.day)}`).join("; ")}. לא נכנסים לאישור הזה.</p>}
        {r.relief > 0 && <p style={pad}>{num(r.relief)} ₪ מתוך הסכום הם הנחות, מתקציב הקהילה.</p>}
        {back && <p style={pad}><Tag tone="red">חזר</Tag> {r.paid!.ref}</p>}
        {r.paid?.st === "paid" && <p style={pad}>אסמכתה {r.paid.ref}</p>}
        {sees && r.paid && !r.paid.st && (r.paid.by === net.me?.id ? <p style={pad}>אושר על ידך. את תשובת הכספים רושם משתמש אחר.</p> : <div className="row wrap" style={pad}><label className="row"><span>תשובת הכספים</span><input type="text" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="אסמכתה, או סיבת ההחזרה" /></label><Btn v="main" disabled={!ref.trim()} onClick={() => act({ t: "transfer", month: r.month, prov: r.prov, ok: true, ref })}>שולם</Btn><Btn disabled={!ref.trim()} onClick={() => act({ t: "transfer", month: r.month, prov: r.prov, ok: false, ref })}>חזר</Btn></div>)}</td></tr>}
    </>
  );
}
/** סגירת חריג ישירות ממסך התשלום. רק למי שמותר לו לרשום נוכחות בקבוצה */
function FixGap({ w, svc, month, look }: { w: World; svc: string; month: number; look: (at: Spot) => void }) {
  const s = w.services.find((x) => x.id === svc)!;
  const [on, setOn] = useState(false);
  const day = useCalc((x) => gaps(x, month, Math.min(monthEnd(month), x.day)).find((g) => g.s.id === svc)?.day ?? null, [svc, month]);
  if (day === null) return null;
  const can = !!net.me && canRecord(w, net.me, svc);
  return <><p style={{ padding: "10px 12px 0" }}>חסר דיווח ל{tpl(s).short} ב-{dm(day)}. <Btn v="quiet" onClick={() => look({ svc, day })}>לראות את המפגש</Btn> {can ? <Btn onClick={() => setOn(true)}>לרשום נוכחות</Btn> : `המפעיל שולח בקשה, ורכז השכונה מאשר.`}</p>{on && <LateRoll w={w} j={{ key: "", kind: "gap", when: 0, size: 0, title: "", why: "", svc, day }} close={() => setOn(false)} />}</>;
}

export function Save({ name, make, children }: { name: string; make: () => string; children: ReactNode }) {
  const [said, setSaid] = useState("");
  return <span className="row"><Btn icon="FileDown" onClick={() => { void saveFile(`${name}.csv`, make()).then((x) => { setSaid(SAID[x]); setTimeout(() => setSaid(""), 4000); }); }}>{children}</Btn><span role="status" className="sm mut">{said}</span></span>;
}
function Reports({ w }: { w: World }) {
  const cur = monthStart(w.day);
  const [m, setM] = useState(monthStart(cur - 1));
  const [see, setSee] = useState<string | null>(null);
  const r = REPORTS.find((x) => x.id === see);
  const rows = useCalc((x) => (r ? r.rows(x, { month: m }) : []), [see, m]);
  const by = useCalc((x) => ready(x));
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>תמונת הרשות ודוחות</h1><p className="mut">נבנים מאותם נתונים שעל המסכים. אין בהם שמות.</p></div><div className="chips" role="group" aria-label="חודש">{[monthStart(cur - 1), cur].map((x) => <button type="button" className="chip" key={x} aria-pressed={m === x} onClick={() => setM(x)}>{monthName(x)}</button>)}</div></div>
      <div className="card xs" tabIndex={0} role="region" aria-label="השכונות"><table className="tb"><thead><tr><th>שכונה</th><th>ניצול הסל</th><th>ימים עד שירות ראשון</th><th>מקומות פנויים</th><th>פניות באיחור</th><th>אנשים למלווה</th></tr></thead><tbody>
        {by.map((b) => <tr key={b.nb}><th scope="row" style={{ color: "var(--ink)" }}>{b.name}<div className="sm mut">{num(b.n)} אנשים</div></th><td className="num">{pct(b.util)}</td><td className="num">{b.first}</td><td className="num">{num(b.seats)}</td><td className="num">{num(b.late)}</td><td className="num">{b.cs.find((c) => c.k === "load")!.ok ? b.cs.find((c) => c.k === "load")!.now : <Tag tone="red">{b.cs.find((c) => c.k === "load")!.now}</Tag>}</td></tr>)}
      </tbody></table></div>
      <h2>להורדה</h2>
      <ul className="card jobs">
        {REPORTS.map((x) => (
          <li key={x.id}><span className="ji"><Icon n="FileSpreadsheet" /></span><div><b>{x.name}</b><p className="mut">{x.about}. מיועד ל{x.who}.</p></div>
            <div className="row wrap ja"><Btn onClick={() => setSee(x.id)}>להציג</Btn><Save name={x.name} make={() => csv(x.rows(w, { month: m }))}>להוריד</Save></div></li>
        ))}
        <li><span className="ji"><Icon n="BookOpen" /></span><div><b>מילון לדוח המחקר</b><p className="mut">מה כל עמודה אומרת ומה פירוש כל ערך.</p></div><div className="row ja"><Save name="מילון" make={() => csv(CODEBOOK)}>להוריד</Save></div></li>
      </ul>
      {r && <Sheet title={r.name} onClose={() => setSee(null)}>{rows.length > 1 ? <><p className="mut sm" style={{ marginBottom: 10 }}>{num(rows.length - 1)} שורות. מוצגות 12 הראשונות.</p><div className="xs" tabIndex={0} role="region" aria-label={r.name}><table className="tb"><thead><tr>{rows[0]!.map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>{rows.slice(1, 13).map((x, i) => <tr key={i}>{x.map((c, k) => <td key={k} className="num">{c}</td>)}</tr>)}</tbody></table></div></> : <Empty icon="FileX" title="אין שורות לחודש הזה" />}</Sheet>}
    </div>
  );
}
export { pct };
