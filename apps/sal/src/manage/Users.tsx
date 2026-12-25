import { useEffect, useState } from "react";
import type { World } from "@sal-ishi/engine/types";
import { listUsers, net, saveUser, type Row } from "../link";
import { Btn, Sheet, Tag } from "../ui/kit";
import { UserFile } from "./UserFile";

const ROLE: Record<string, string> = { ops: "ניהול ותפעול", companion: "מלווה", provider: "מפעיל שירות", state: "מטה, נתונים מצטברים", citizen: "אזרח" };
const EXTRA: [string, string, string][] = [["hq", "ניהול ארצי", "רואה את כל השכונות, מקים שכונה, מאשר הסכם ופרטיות"], ["fin", "בקרה כספית", "מאשר תשלום ורושם אסמכתאות, בלי שמות"], ["prof", "הגורם המקצועי", "מחליט בבקשות שעלו לרמה הארצית ובסוגי שירות חדשים"], ["research", "חוקר מאושר", "מוריד את דוח המדידה, בלי מזהים"], ["admin", "מנהל משתמשים", "פותח וסוגר הרשאות"]];
const NEW: Row = { id: "", name: "", role: "companion", scope: {}, active: true };

/** מי נכנס למערכת ומה מותר לו. קיים רק מול השרת */
export function Users({ w }: { w: World }) {
  const [xs, setXs] = useState<Row[] | null>(null);
  const [ed, setEd] = useState<Row | null>(null);
  const [err, setErr] = useState("");
  const [file, setFile] = useState(false);
  const [opened, setOpened] = useState(0);
  const load = () => void listUsers().then(setXs).catch(() => setErr("אין גישה לרשימת המשתמשים"));
  useEffect(load, []);
  const what = (u: Row) => [net.auths.all.length > 1 && ([u.scope.auth ?? []].flat() as string[]).join(" ו-"), u.scope.comp && `מלווה ${w.comps.find((c) => c.id === u.scope.comp)?.name ?? ""}`, u.scope.prov, (u.scope.nbs as string[] | undefined)?.map((n) => w.nbs.find((x) => x.id === n)?.name).join(", "), ...EXTRA.filter((e) => u.scope[e[0]]).map((e) => e[1])].filter(Boolean).join(", ");
  return (
    <div className="page">
      <div className="row sp wrap"><div><h1>{xs ? `${xs.filter((x) => x.active).length} משתמשים פעילים` : "משתמשים"}</h1><p className="mut">כל שינוי נרשם ביומן שאי אפשר למחוק. אי אפשר לשנות את עצמך.</p></div><div className="row wrap"><Btn v="main" icon="UserPlus" onClick={() => setEd(NEW)}>משתמש חדש</Btn><Btn icon="FileUp" onClick={() => setFile(true)}>לפתוח מקובץ</Btn></div></div>
      {opened > 0 && <p role="status" className="card pad">{opened === 1 ? "נפתח משתמש אחד" : `נפתחו ${opened} משתמשים`}</p>}
      {err && <p role="alert">{err}</p>}
      <div className="card xs"><table className="tb"><thead><tr><th>שם</th><th>תפקיד</th><th className="hide-m">היקף</th><th>מצב</th></tr></thead><tbody>
        {(xs ?? []).map((u) => <tr key={u.id}><td>{u.id === net.me?.id ? <b>{u.name}</b> : <button type="button" className="lnk" onClick={() => setEd(u)}>{u.name}</button>}<div className="sm mut">{u.id}</div></td><td>{ROLE[u.role]}</td><td className="hide-m">{what(u)}</td><td>{u.active ? <Tag tone="green">פעיל</Tag> : <Tag>סגור</Tag>}</td></tr>)}
      </tbody></table></div>
      {file && <UserFile w={w} xs={xs ?? []} close={() => setFile(false)} done={(n) => { setFile(false); setOpened(n); load(); }} />}
      {ed && <Edit w={w} x={ed} fresh={ed === NEW} close={() => setEd(null)} done={() => { setEd(null); load(); }} />}
    </div>
  );
}
function Edit({ w, x, fresh, close, done }: { w: World; x: Row; fresh: boolean; close: () => void; done: () => void }) {
  const [u, setU] = useState<Row>(x);
  const [err, setErr] = useState("");
  const s = u.scope;
  const set = (k: string, v: unknown) => setU({ ...u, scope: { ...s, [k]: v || undefined } });
  const nbs = (s.nbs as string[] | undefined) ?? [];
  const stop = !u.id.trim() ? "חסר מזהה מספק ההזדהות" : !u.name.trim() ? "חסר שם" : u.role === "companion" && !s.comp ? "לבחור מלווה" : u.role === "provider" && !s.prov ? "לבחור מפעיל" : u.role === "citizen" && !s.pid ? "חסר מזהה תיק" : "";
  return (
    <Sheet title={fresh ? "משתמש חדש" : u.name} onClose={close} foot={<><Btn v="main" big disabled={!!stop} onClick={() => void saveUser(u).then(done).catch(() => setErr("השמירה לא התקבלה. לבדוק את הפרטים ולנסות שוב"))}>לשמור</Btn>{!fresh && <Btn big v={u.active ? "bad" : "line"} onClick={() => void saveUser({ ...u, active: !u.active }).then(done).catch(() => setErr("השמירה לא התקבלה"))}>{u.active ? "לסגור גישה" : "לפתוח גישה"}</Btn>}{(stop || err) && <span role="status" className="sm mut" style={{ alignSelf: "center" }}>{err || stop}</span>}</>}>
      <div className="col form">
        <label><b>מזהה מספק ההזדהות</b><input type="text" value={u.id} disabled={!fresh} onChange={(e) => setU({ ...u, id: e.target.value })} /></label>
        <label><b>שם</b><input type="text" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} /></label>
        <label><b>תפקיד</b><select value={u.role} onChange={(e) => setU({ ...u, role: e.target.value, scope: {} })}>{Object.entries(ROLE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {u.role === "companion" && <label><b>מלווה</b><select value={String(s.comp ?? "")} onChange={(e) => set("comp", e.target.value)}><option value="">לבחור</option>{w.comps.map((c) => <option key={c.id} value={c.id}>{c.name}, {w.nbs.find((n) => n.id === c.nb)?.name}</option>)}</select></label>}
        {u.role === "provider" && <label><b>מפעיל</b><select value={String(s.prov ?? "")} onChange={(e) => set("prov", e.target.value)}><option value="">לבחור</option>{w.ops.prov.map((p) => <option key={p.id}>{p.name}</option>)}</select></label>}
        {net.auths.all.length > 1 && (u.role === "provider" || u.role === "ops") && <div><b>רשויות</b><p className="sm mut">{u.role === "ops" ? "בלי בחירה, תפקיד ארצי רואה את כולן" : `בלי בחירה: ${net.auths.cur}`}</p><div className="chips" role="group" aria-label="רשויות" style={{ marginTop: 6 }}>{net.auths.all.map((a) => { const on = ([s.auth ?? []].flat() as string[]); return <button type="button" className="chip" key={a} aria-pressed={on.includes(a)} onClick={() => { const y = on.includes(a) ? on.filter((k) => k !== a) : [...on, a]; set("auth", y.length ? y : undefined); }}>{a}</button>; })}</div></div>}
        {u.role === "citizen" && <label><b>מזהה תיק</b><input type="text" value={String(s.pid ?? "")} onChange={(e) => set("pid", e.target.value.trim())} /></label>}
        {u.role === "ops" && <>
          <div><b>שכונות</b><div className="chips" role="group" aria-label="שכונות" style={{ marginTop: 6 }}>{w.nbs.map((n) => <button type="button" className="chip" key={n.id} aria-pressed={nbs.includes(n.id)} onClick={() => { const y = nbs.includes(n.id) ? nbs.filter((k) => k !== n.id) : [...nbs, n.id]; set("nbs", y.length ? y : undefined); }}>{n.name}</button>)}</div></div>
          <div className="col" style={{ gap: 8 }}>{EXTRA.map(([k, n, d]) => <button type="button" role="checkbox" aria-checked={!!s[k]} className="opt sq" key={k} onClick={() => set(k, !s[k])}><i className="k">{s[k] ? "✓" : ""}</i><b>{n}</b><span>{d}</span></button>)}</div>
        </>}
      </div>
    </Sheet>
  );
}
