import { net, REMOTE } from "../link";
import { useRef, useState } from "react";
import { full, live } from "@sal-ishi/engine/core";
import { checkFile, COLS, sample, sampleUpdate, type Checked } from "@sal-ishi/engine/intake";
import { spread, team, unassigned } from "@sal-ishi/engine/ops";
import { csv } from "@sal-ishi/engine/reports";
import { readXlsx } from "../xlsx";
import type { World } from "@sal-ishi/engine/types";
import { num, rel } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, useCalc } from "../store";
import { Btn, Icon, Sheet, Tag } from "../ui/kit";
import { Pick, Save } from "./Manage";

/** מהקובץ ועד השירות הראשון: איפה כל אדם עומד, ומי תקוע */
export function Intake({ w, nb }: { w: World; nb?: string }) {
  const [up, setUp] = useState(false);
  const st = useCalc((x) => {
    const ps = x.people.filter((p) => (nb ? p.nb === nb : !x.nbs.find((n) => n.id === p.nb)!.setup) && (p.joined > x.day || p.joined > x.day - 60));
    const s: [string, string, number, string][] = [
      ["בלי מלווה", "לשבץ היום", ps.filter((p) => !p.comp).length, "red"],
      ["מחכים לשיחת היכרות", "תוך יומיים מהשיבוץ", ps.filter((p) => p.comp && !p.goals.length).length, "amber"],
      ["בלי מדידת כניסה", "בשיחת ההיכרות", ps.filter((p) => p.goals.length && !p.meas.length).length, "amber"],
      ["בלי שירות ראשון", "תוך 14 ימים", ps.filter((p) => p.meas.length && !p.enr.length).length, "blue"],
      ["כבר מגיעים", "לפחות הגעה אחת", ps.filter((p) => p.enr.some((e) => e.att.some((a) => a[1] === "came"))).length, "green"],
    ];
    return { s, n: ps.length };
  }, [nb]);
  const free = unassigned(w, nb);
  const mv = useCalc((x) => spread(x, unassigned(x, nb)), [nb]);
  const per = [...new Set(mv.map((m) => m[1]))].map((c) => ({ c: w.comps.find((x) => x.id === c)!, k: mv.filter((m) => m[1] === c).length }));
  const ts = useCalc((x) => new Map(team(x).map((t) => [t.c.id, t.n])));
  const short = live(w).concat(w.nbs.filter((n) => n.setup)).map((n) => { const cs = w.comps.filter((c) => c.nb === n.id); const tot = cs.reduce((a, c) => a + (ts.get(c.id) ?? 0), 0) + free.filter((p) => p.nb === n.id).length; return { n, k: free.some((p) => p.nb === n.id) ? Math.max(0, Math.ceil(tot / w.rules.caseload) - cs.length) : 0 }; }).filter((x) => x.k);
  const stuck = free.length - mv.length;
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>{free.length ? `${free.length} אנשים מחכים לשיבוץ` : "כולם משובצים"}</h1><p className="mut">מי שהצטרף ב-60 הימים האחרונים, עד השירות הראשון</p></div><Btn v="main" icon="Upload" onClick={() => setUp(true)}>לקלוט קובץ זכאים</Btn></div>
      <Pick w={w} base="intake" nb={nb} setup />
      <ol className="pipe">{st.s.map(([t, s, n, c]) => <li key={t}><b className="num">{num(n)}</b><span>{t}</span><small className="mut">{s}</small><i className={c} style={{ height: 5 }} /></li>)}</ol>
      {free.length > 0 && (
        <section className="card pad col">
          <div><h2>הצעת שיבוץ</h2><p className="mut">לפי העומס המשוקלל של כל מלווה. אדם ברמה 3 נספר כאחד וחצי.</p></div>
          {per.length > 0 && <div className="xs"><table className="tb"><thead><tr><th>מלווה</th><th>שכונה</th><th>היום</th><th>תוספת</th><th>אחרי</th></tr></thead><tbody>{per.map(({ c, k }) => { const a = ts.get(c.id) ?? 0; return <tr key={c.id}><td><b>{c.name}</b></td><td>{w.nbs.find((n) => n.id === c.nb)!.name}</td><td className="num">{a}</td><td className="num">{k}</td><td className="num">{a + k > w.rules.caseload ? <Tag tone="red">{a + k}, מעל התקן</Tag> : <b>{a + k}</b>}</td></tr>; })}</tbody></table></div>}
          {short.map((x) => <p key={x.n.id}><Tag tone="amber">חסר צוות</Tag> כדי להישאר בתקן צריך ב{x.n.name} עוד {x.k === 1 ? "מלווה אחת" : `${x.k} מלוות`}. <button type="button" className="lnk" onClick={() => go(`manage-team_${x.n.id}`)}>להוסיף</button></p>)}
          {stuck > 0 && <p><Tag tone="red">{stuck} בלי הצעה</Tag> אין מלווה פנויה בשכונה שלהם.</p>}
          <details><summary className="lnk" style={{ cursor: "pointer" }}>מי הם</summary><ul className="chips" style={{ marginTop: 8 }}>{free.slice(0, 40).map((p) => <li key={p.id} className="tag">{full(p)}, {p.age}, רמה {p.level}{p.lang !== "עברית" ? `, ${p.lang}` : ""}</li>)}</ul></details>
          {mv.length > 0 && <div><Btn v="main" big onClick={() => act({ t: "assign", moves: mv })}>לשבץ {mv.length} אנשים</Btn></div>}
        </section>
      )}
      <section className="col">
        <h2>קבצים שנקלטו</h2>
        <div className="card xs"><table className="tb"><thead><tr><th>מתי</th><th>שכונה</th><th>קובץ</th><th>נקלטו</th><th>הוחזרו לתיקון</th></tr></thead><tbody>{w.ops.batches.slice().reverse().map((b, i) => <tr key={i}><td>{rel(b.day, w.day)}</td><td>{w.nbs.find((n) => n.id === b.nb)!.name}</td><td>{b.file}</td><td className="num">{b.ok}</td><td className="num">{b.bad}</td></tr>)}</tbody></table></div>
      </section>
      {up && <Upload w={w} nb={nb} close={() => setUp(false)} />}
    </div>
  );
}

function Upload({ w, nb: from, close }: { w: World; nb?: string; close: () => void }) {
  const [nb, setNb] = useState(from ?? w.nbs[0]?.id ?? "");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const practice = !REMOTE || net.demo;
  const [broken, setBroken] = useState("");
  const load = async (f: File) => {
    setBroken("");
    try {
      setText(/\.xls[xm]?$/i.test(f.name) ? await readXlsx(new Uint8Array(await f.arrayBuffer())) : await f.text());
      setName(f.name);
    } catch (e) {
      setText("");
      setBroken(e instanceof Error ? e.message : "הקובץ לא נקרא");
    }
  };
  const res: Checked | null = useCalc((x) => (text ? checkFile(x, text) : null), [text]);
  const ok = res?.lines.filter((l) => l.ok) ?? [];
  const bad = res?.lines.filter((l) => l.errs.length && !l.same) ?? [];
  const same = res?.lines.filter((l) => l.same).length ?? 0;
  const changed = res?.lines.filter((l) => l.upd) ?? [];
  const kept = res?.lines.filter((l) => l.note) ?? [];
  const name_ = (ext: string) => { const p = w.people.find((x) => x.ext === ext); return p ? full(p) : ext; };
  const upd = res?.lines.flatMap((l) => (l.upd ? [l.upd] : [])) ?? [];
  const stop = upd.filter((u) => (u.level ?? 0) > 3).length;
  return (
    <Sheet title="קליטת זכאים" onClose={close} foot={res && !res.missing.length ? <><Btn v="main" big disabled={(!ok.length && !upd.length) || !nb} onClick={() => { act({ t: "import", nb, file: name, rows: ok.map((l) => l.ok!), bad: bad.length, ...(upd.length ? { upd } : {}) }); close(); }}>{ok.length && upd.length ? `לקלוט ${ok.length} ולעדכן ${upd.length}` : ok.length ? `לקלוט ${ok.length} אנשים` : upd.length ? `לעדכן ${upd.length === 1 ? "אדם אחד" : `${upd.length} אנשים`}` : "אין מה לקלוט"}</Btn>{bad.length > 0 && <Save name="לתיקון" make={() => csv([[...res.head, "מה לתקן"], ...bad.map((l) => [...l.raw, l.errs.join(". ")])])}>{bad.length} לתיקון</Save>}</> : undefined}>
      <div className="col" style={{ gap: 16 }}>
        <label className="col" style={{ gap: 6 }}><b>לאיזו שכונה</b><select value={nb} onChange={(e) => setNb(e.target.value)}>{w.nbs.map((n) => <option key={n.id} value={n.id}>{n.name}{n.setup ? ", בהקמה" : ""}</option>)}</select></label>
        <input ref={ref} type="file" accept=".xlsx,.csv,.txt,.tsv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} />
        {broken && <p role="alert"><Tag tone="red">לא נקרא</Tag> {broken}</p>}
        {practice && <p>בנתוני תרגול קולטים רק את קובץ הדוגמה, כדי שלא יעלו לכאן אנשים אמיתיים.</p>}
        <div className="row wrap">{!practice && <Btn icon="FileUp" onClick={() => ref.current?.click()}>לבחור קובץ</Btn>}<Btn v="quiet" onClick={() => { setText(sample(nb)); setName("קובץ לדוגמה"); }}>לנסות עם קובץ לדוגמה</Btn>{w.people.some((x) => x.ext?.startsWith(`P-${nb}-`)) && <Btn v="quiet" onClick={() => { setText(sampleUpdate(nb)); setName("קובץ לדוגמה עם שינויים"); }}>קובץ לדוגמה עם שינויים</Btn>}<Save name="תבנית" make={() => csv([Object.values(COLS).map((c) => c.name)])}>תבנית ריקה</Save></div>
        {!practice && <label className="col" style={{ gap: 6 }}><span>או להדביק מאקסל, כולל שורת הכותרת</span><textarea value={text && name === "הדבקה" ? text : ""} onChange={(e) => { setText(e.target.value); setName("הדבקה"); }} /></label>}
        {!res && <details><summary className="lnk" style={{ cursor: "pointer" }}>אילו עמודות צריך</summary><table className="tb"><tbody>{Object.values(COLS).map((c) => <tr key={c.name}><td><b>{c.name}</b></td><td>{c.must ? "חובה" : "רשות"}</td><td className="mut">{c.about}</td></tr>)}</tbody></table></details>}
        {res && res.missing.length > 0 && <p role="alert"><Tag tone="red">חסרות עמודות</Tag> {res.missing.join(", ")}</p>}
        {res && !res.missing.length && (
          <div role="status" className="col">
            <p className="row wrap"><Icon n="FileCheck" /><b>{name}</b><Tag tone="green">{ok.length} תקינות</Tag>{bad.length > 0 && <Tag tone="red">{bad.length} לתיקון</Tag>}{upd.length > 0 && <Tag tone="blue">{upd.length} עם שינויים</Tag>}{same > 0 && <Tag tone="green">{same} ללא שינוי</Tag>}</p>
            {stop > 0 && <p>{stop === 1 ? "אדם אחד עבר" : `${stop} אנשים עברו`} לרמה 4 ומעלה, ויוצאים מהתוכנית. המלווה מקבלת על כך רישום.</p>}
            {changed.length > 0 && <table className="tb"><thead><tr><th>מי</th><th>מה משתנה</th><th>היה</th><th>יהיה</th></tr></thead><tbody>{changed.slice(0, 20).flatMap((l) => (l.changes ?? []).map((c, i) => <tr key={`${l.n}-${i}`}><td>{i === 0 ? name_(l.upd!.ext) : ""}</td><td>{c.what}</td><td className="mut" dir="auto">{c.from}</td><td dir="auto"><b>{c.to}</b></td></tr>))}</tbody></table>}
            {changed.length > 20 && <p className="sm mut">מוצגים 20 הראשונים מתוך {changed.length}.</p>}
            {res.lines.some((l) => l.zero) && <p className="sm"><Tag tone="amber">תוקן</Tag> ל-{res.lines.filter((l) => l.zero).length} מספרי טלפון נוסף 0 בהתחלה, כי אקסל מוחק אותו.</p>}
            {kept.map((l) => <p key={l.n} className="sm"><Tag tone="amber">לא מוחלף</Tag> {name_(l.ext!)}: {l.note}</p>)}
            {bad.length > 0 && <table className="tb"><thead><tr><th>שורה</th><th>מזהה</th><th>מה לתקן</th></tr></thead><tbody>{bad.slice(0, 20).map((l) => <tr key={l.n}><td className="num">{l.n}</td><td className="num">{l.raw[0]}</td><td>{l.errs.join(". ")}</td></tr>)}</tbody></table>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
