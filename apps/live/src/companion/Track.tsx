import { useState, type ReactNode } from "react";
import { live, person, say, wallet } from "../engine/core";
import { TPL, BASE, CATS, CAT_IDS, WALLET } from "../engine/data";
import { canLight, CONTRIB, contribLeft, discLevel, EXITS, fund, mealBlock, rag, reqText } from "../engine/policy";
import type { ContribId, ExitId, Person, World } from "../engine/types";
import { dm, num } from "../engine/util";
import { go } from "../nav";
import { act, useCalc } from "../store";
import { Btn, Icon, Sheet, Tag } from "../ui/kit";

type Open = "" | "review" | "disc" | "meal" | "contrib" | "exit" | "appeal";
const RAG = { green: ["green", "ירוק: פעילות קבועה"], amber: ["amber", "צהוב: פעילות נמוכה"], red: ["red", "אדום: לפנות"] } as const;

/** איך מלווים את האדם, ומה אפשר לאשר לו מעבר לסל הרגיל */
export function Track({ w, p }: { w: World; p: Person }) {
  const [o, setO] = useState<Open>("");
  const c = useCalc((x) => { const q = person(x, p.id); return q ? { rag: rag(x, q), meal: mealBlock(x, q), left: contribLeft(x, q), fund: fund(x, q.nb).free } : null; }, [p.id]);
  if (!c) return null;
  const wait = (w.ops.req ?? []).filter((r) => r.pid === p.id && r.st === "open");
  const close = () => setO("");
  const bonus = wallet(w, p).total - WALLET;
  return (
    <section className="card pad col">
      <div className="row sp wrap"><h2>מסלול הליווי</h2><Tag tone={RAG[c.rag][0]}>{RAG[c.rag][1]}</Tag></div>
      <p>{p.track?.k === "pause" ? `בהשהיה עד ${dm(p.track.until!)}. אפשר לחזור בכל רגע.` : p.track ? `${say(p, "מנהל", "מנהלת")} לבד מאז ${dm(p.track.from)}. שיחה אחת לשלושה חודשים.` : `ליווי רגיל. ניהול עצמאי, לבקשת האדם, אפשרי מ-${dm(p.joined + w.rules.policy.lightAfter)}.`}{p.disc ? ` הנחה של ${p.disc.pct}% בהשתתפות העצמית.` : ""}{bonus > 0 ? ` ${bonus} נקודות נוספו החודש.` : ""}</p>
      {wait.map((r) => <p key={r.id} className="sm"><Icon n="Hourglass" s={15} /> {reqText(r)}: מחכה {r.at === "mgr" ? "לרכז" : "לרמה הארצית"} מאז {dm(r.day)}</p>)}
      <div className="row wrap">
        {p.track ? <Btn onClick={() => act({ t: "track", pid: p.id, k: "full" })}>לחזור לליווי רגיל</Btn> : canLight(w, p) && <Btn onClick={() => act({ t: "track", pid: p.id, k: "light" })}>{say(p, "ביקש", "ביקשה")} לנהל לבד</Btn>}
        <Btn onClick={() => setO("review")}>בחינה משותפת</Btn>
        <Btn onClick={() => setO("disc")}>הנחה</Btn>
        <Btn onClick={() => setO("contrib")}>תרומה לקהילה</Btn>
        <Btn onClick={() => setO("meal")}>ארוחה חמה</Btn>
        <Btn v="quiet" onClick={() => setO("appeal")}>ערר</Btn>
        <Btn v="quiet" onClick={() => setO("exit")}>יציאה מהתוכנית</Btn>
      </div>
      {o === "review" && <Review p={p} close={close} />}
      {o === "disc" && <Disc w={w} p={p} close={close} />}
      {o === "meal" && <Ask title="ארוחה חמה" close={close} go="לאשר ארוחות" stop={c.meal} picks={["אחרי אשפוז או ניתוח", "ירידה בתפקוד", "ממצא תזונתי באבחון"]} done={(why) => act({ t: "meal", pid: p.id, why })}><p>שלוש ארוחות בשבוע{w.rules.policy.mealWeeks ? `, ל-${w.rules.policy.mealWeeks} שבועות` : ""}. שבוע לפני הסוף הפנייה חוזרת אלייך לבחינה מחדש. כדאי להציע גם ייעוץ תזונה, אבל זה לא תנאי.</p></Ask>}
      {o === "appeal" && <Ask title="ערר לוועדת הסל" close={close} go="לשלוח" stop="" picks={[]} done={(why) => act({ t: "appeal", pid: p.id, why, role: "companion" })}><p>הערר עולה לרמה הארצית, והתשובה חוזרת לתיק.</p></Ask>}
      {o === "contrib" && (
        <Sheet title="תרומה לקהילה" onClose={close}>
          <div className="col">
            <p>{c.left === null ? "ערך הנקודות עוד לא נקבע, ולכן אי אפשר לזכות." : c.left <= 0 ? "הגיע לתקרה החודשית." : `אפשר עוד ${c.left} נקודות החודש. הן באות מתקציב הקהילה, שנשארו בו ${num(c.fund)} ₪.`}</p>
            {(Object.keys(CONTRIB) as ContribId[]).map((k) => <Btn key={k} wide disabled={!c.left || c.left <= 0} onClick={() => { act({ t: "contrib", pid: p.id, what: k }); close(); }}>{say(p, CONTRIB[k], CONTRIB[k].replace("הוביל", "הובילה").replace("ארגן", "ארגנה").replace("בישל", "בישלה").replace("עזר", "עזרה"))}</Btn>)}
          </div>
        </Sheet>
      )}
      {o === "exit" && (
        <Sheet title="יציאה מהתוכנית" onClose={close}>
          <div className="col">
            <p>המקומות בקבוצות מתפנים מיד. הנוכחות והתשלומים נשמרים. מי שלא משתתף לא יוצא בגלל זה: בשביל זה יש בחינה משותפת.</p>
            {(Object.keys(EXITS) as ExitId[]).map((k) => <Btn key={k} wide onClick={() => { go("companion-people"); act({ t: "exit", pid: p.id, why: k }); }}>{EXITS[k]}</Btn>)}
          </div>
        </Sheet>
      )}
    </section>
  );
}
function Review({ p, close }: { p: Person; close: () => void }) {
  const [r, setR] = useState<"adapt" | "light" | "pause">("adapt");
  const [why, setWhy] = useState("");
  const xs = [["adapt", "ממשיכים, עם התאמה", "צעד קטן יותר: הליכה עם מתנדב, תרגילים בבית, מוצר מניעה"], ["light", "ליווי שימור", "שיחה אחת לשלושה חודשים ומעקב. דורש אישור רכז"], ["pause", "השהיה של שלושה חודשים", "לבקשת האדם, עם חזרה בכל עת. דורש אישור רכז"]] as const;
  return (
    <Sheet title="בחינה משותפת" onClose={close} foot={<Btn v="main" big wide disabled={!why.trim()} onClick={() => { act({ t: "review", pid: p.id, res: r, why: why.trim() }); close(); }}>לשמור</Btn>}>
      <div className="col">
        <div className="col" role="radiogroup" aria-label="החלטה" style={{ gap: 8 }}>{xs.map(([k, t, s]) => <button type="button" role="radio" key={k} aria-checked={r === k} className="opt" onClick={() => setR(k)}><i className="k">{r === k && <Icon n="Check" s={14} />}</i><b>{t}</b><span>{s}</span></button>)}</div>
        <label className="col" style={{ gap: 6 }}><b>למה</b><textarea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="מה ניסינו, ומה החסם" /></label>
      </div>
    </Sheet>
  );
}
function Disc({ w, p, close }: { w: World; p: Person; close: () => void }) {
  const [n, setN] = useState(10);
  const at = discLevel(w, p, n);
  return (
    <Ask title="הנחה בהשתתפות העצמית" close={close} go={at === "comp" ? `לאשר ${n}%` : "לשלוח לאישור"} stop="" picks={["מוכרים ברווחה", "הבטחת הכנסה"]} done={(why) => act({ t: "disc", pid: p.id, pct: n, why })}>
      <label className="rng"><span className="row sp"><span>כמה מהמחיר לכסות</span><b className="num">{n}%</b></span><input type="range" min={5} max={50} step={5} value={n} onChange={(e) => setN(+e.target.value)} /></label>
      <p>{at === "comp" ? "בסמכות שלך. ההנחה פועלת מיד." : at === "mgr" ? "עולה לאישור הרכז." : "עולה לרמה הארצית."} המפעיל מקבל את המחיר המלא, וההפרש יורד מתקציב הקהילה.</p>
    </Ask>
  );
}
function Ask({ title, picks, stop, go: label, done, close, children }: { title: string; picks: string[]; stop: string; go: string; done: (why: string) => void; close: () => void; children: ReactNode }) {
  const [why, setWhy] = useState("");
  return (
    <Sheet title={title} onClose={close} foot={<><Btn v="main" big wide disabled={!!stop || !why.trim()} onClick={() => { done(why.trim()); close(); }}>{label}</Btn>{stop && <span role="status" className="sm mut">{stop}</span>}</>}>
      <div className="col">
        {children}
        {picks.length > 0 && <div className="chips" role="group" aria-label="סיבה">{picks.map((x) => <button type="button" className="chip" key={x} aria-pressed={why === x} onClick={() => setWhy(x)}>{x}</button>)}</div>}
        <label className="col" style={{ gap: 6 }}><b>סיבה</b><input type="text" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
      </div>
    </Sheet>
  );
}

/** הצעה של ספק או יוזמה: מגיעה לרכז עם מועד לתשובה */
export function Suggest({ w, nb, close }: { w: World; nb: string; close: () => void }) {
  const [name, setName] = useState("");
  const [tpl, setTpl] = useState("new");
  const [note, setNote] = useState("");
  const [to, setTo] = useState(nb);
  return (
    <Sheet title="להציע ספק או יוזמה" onClose={close} foot={<Btn v="main" big wide disabled={!name.trim() || !note.trim()} onClick={() => { act({ t: "suggest", nb: to, name: name.trim(), tpl, note: note.trim() }); close(); }}>לשלוח לבדיקה</Btn>}>
      <div className="col form">
        {!nb && <label><b>שכונה</b><select value={to} onChange={(e) => setTo(e.target.value)}><option value="">לבחור</option>{live(w).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></label>}
        <label><b>שם</b><input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="חוג, עמותה או תושב שיוזם" /></label>
        <label><b>סוג</b><select value={tpl} onChange={(e) => setTpl(e.target.value)}><option value="new">משהו שעוד אין בקטלוג</option>{CAT_IDS.map((c) => <optgroup key={c} label={CATS[c].name}>{TPL.filter((t) => t.cat === c && BASE(t)).map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</optgroup>)}</select></label>
        <label><b>במה מדובר</b><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="מה עושים, איפה, למי זה מתאים" /></label>
      </div>
    </Sheet>
  );
}
