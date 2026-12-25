import { useRef, useState } from "react";
import { capOf, full as fullName, priceOf, tpl } from "@sal-ishi/engine/core";
import { outliers, refPrice } from "@sal-ishi/engine/policy";
import { allTpl, catalogFile, checkCatalog, tplBy } from "@sal-ishi/engine/catalog";
import { CATS, CAT_IDS, T } from "@sal-ishi/engine/data";
import { net } from "../link";
import { readXlsx } from "../xlsx";
import { DOCS, DOC_IDS, docState, groups, LOW_FILL, provOf, ready, type Fill } from "@sal-ishi/engine/ops";
import type { DocId, Provider, World } from "@sal-ishi/engine/types";
import { changePreview, moveBlock, type Move } from "@sal-ishi/engine/move";
import { DOW, DOWS, dm, fromIso, iso, pct } from "@sal-ishi/engine/util";
import { go } from "../nav";
import { act, useCalc } from "../store";
import { Btn, Empty, Icon, Sheet, Tag } from "../ui/kit";
import { Pick, Save } from "./Manage";

/** הקבוצות והמפעילים: תפוסה, אמינות, מסמכים */
export function Services({ w, nb, prov, cat }: { w: World; nb?: string; prov: boolean; cat?: boolean }) {
  return (
    <div className="page">
      <div className="chips" role="group" aria-label="תצוגה"><button type="button" className="chip" aria-pressed={!prov && !cat} onClick={() => go("manage-services")}>קבוצות</button><button type="button" className="chip" aria-pressed={prov} onClick={() => go("manage-services_prov")}>מפעילים</button>{net.me?.hq && <button type="button" className="chip" aria-pressed={!!cat} onClick={() => go("manage-services_cat")}>קטלוג</button>}</div>
      {cat && net.me?.hq ? <Catalog w={w} /> : prov ? <Provs w={w} /> : <Groups w={w} nb={nb} />}
    </div>
  );
}
type Sort = "fill" | "wait" | "rep";
const isGroup = (g: Fill) => ["group", "small"].includes(tpl(g.s).kind);
function Groups({ w, nb }: { w: World; nb?: string }) {
  const [by, setBy] = useState<Sort>("fill");
  const [sel, setSel] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const xs = useCalc((x) => groups(x, nb).filter((g) => tpl(g.s).kind !== "product" && (nb || g.s.status !== "draft")), [nb]);
  const goods = useCalc((x) => x.services.filter((s) => tpl(s).kind === "product" && s.status !== "closed" && (nb ? s.nb === nb : s.status !== "draft")), [nb]);
  const rows = xs.slice().sort((a, b) => (by === "fill" ? Number(isGroup(b)) - Number(isGroup(a)) || a.fill - b.fill : by === "wait" ? b.wait - a.wait : a.rep - b.rep || b.off - a.off));
  const cur = xs.find((x) => x.s.id === sel);
  const high = useCalc((x) => new Set(outliers(x).map((o) => o.s.id)));
  const low = xs.filter((x) => isGroup(x) && !x.s.status && x.fill < LOW_FILL).length;
  const full = xs.filter((x) => x.fill >= 1).length;
  const draft = nb && w.nbs.find((n) => n.id === nb)?.setup;
  return (
    <>
      <div className="row sp wrap"><div><h1>{draft ? `${xs.length + goods.length} שירותים בתוכנית` : `${full} קבוצות מלאות, ${low === 1 ? "אחת כמעט ריקה" : `${low} כמעט ריקות`}`}</h1><p className="mut">{draft ? "ייפתחו ביום פתיחת השכונה" : "דיווח וביטולים בארבעת השבועות האחרונים"}</p></div><Btn v="main" icon="Plus" onClick={() => setAdd(true)}>להוסיף קבוצה</Btn></div>
      <Pick w={w} base="services" nb={nb} setup />
      {!draft && <div className="chips" role="group" aria-label="מיון">{([["fill", "תפוסה נמוכה קודם"], ["wait", "תור ארוך קודם"], ["rep", "דיווח חסר קודם"]] as [Sort, string][]).map(([k, t]) => <button type="button" className="chip" key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{t}</button>)}</div>}
      {rows.length ? (
        <div className="card xs"><table className="tb"><thead><tr><th>קבוצה</th><th className="hide-m">מתי</th><th style={{ width: "24%" }}>תפוסה</th><th className="hide-m">מחיר</th><th>ממתינים</th><th>דיווח</th><th className="hide-m">ביטולי מפעיל</th></tr></thead><tbody>
          {rows.map((g) => (
            <tr key={g.s.id}><td><button type="button" className="lnk" onClick={() => setSel(g.s.id)}>{tpl(g.s).name}</button><div className="sm mut">{w.nbs.find((n) => n.id === g.s.nb)!.name}, {g.s.provider}{g.s.status === "paused" ? ". מוקפא" : ""}</div>{g.s.next && <Tag tone="amber">משתנה ב-{dm(g.s.until!)}</Tag>}{g.s.opened > w.day && <Tag tone="blue">מתחילה ב-{dm(g.s.opened)}</Tag>}</td>
              <td className="num hide-m">{g.s.days.map((d) => DOWS[d]).join(" ")} {g.s.hour}</td>
              <td>{capOf(g.s) > 900 ? <span className="mut">לפי אישור, {g.s.taken} מקבלים</span> : <div className="ub"><div className="bar"><i style={{ width: pct(Math.min(1, g.fill)), background: g.fill >= 1 ? "var(--am)" : g.fill < LOW_FILL ? "#8792A3" : undefined }} /></div><span className="num">{g.s.taken}/{capOf(g.s)}</span></div>}</td>
              <td className="num hide-m">{high.has(g.s.id) ? <Tag tone="amber">{priceOf(g.s)} ₪, חריג</Tag> : `${priceOf(g.s)} ₪`}</td><td className="num">{g.wait || ""}</td><td className="num">{g.rep < 1 ? <Tag tone="red">{pct(g.rep)}</Tag> : pct(g.rep)}</td><td className="num hide-m">{g.off > 0.1 ? <Tag tone="red">{pct(g.off)}</Tag> : pct(g.off)}</td></tr>))}
        </tbody></table></div>
      ) : <Empty icon="Store" title="עוד אין שירותים">אפשר להוסיף קבוצה, או להעתיק לוח משכונה אחרת במסך ההקמה.</Empty>}
      {goods.length > 0 && <details className="card pad"><summary style={{ cursor: "pointer", fontWeight: 700 }}>מוצרים: {goods.length}</summary><ul className="facts">{goods.map((s) => <li key={s.id}><Icon n="ShoppingBasket" s={18} /><span>{tpl(s).name}, {w.nbs.find((n) => n.id === s.nb)!.name}, {s.provider}, <span style={{ whiteSpace: "nowrap" }}>{priceOf(s)} ₪</span></span></li>)}</ul></details>}
      {cur && <Group w={w} g={cur} close={() => setSel(null)} />}
      {add && <Add w={w} nb={nb} close={() => setAdd(false)} />}
    </>
  );
}
function Group({ w, g, close }: { w: World; g: Fill; close: () => void }) {
  const s = g.s;
  const t = tpl(s);
  const [sure, setSure] = useState(false);
  const [edit, setEdit] = useState(false);
  const alt = w.services.filter((x) => x.nb === s.nb && x.id !== s.id && !x.status && !tpl(x).gated && tpl(x).cat === t.cat && x.taken < capOf(x));
  const free = alt.reduce((a, x) => a + capOf(x) - x.taken, 0);
  const ref = useCalc((x) => refPrice(x, s.tpl, x.nbs.find((n) => n.id === s.nb)?.auth), [s.id]);
  if (edit) return <MoveForm w={w} id={s.id} back={() => setEdit(false)} close={close} />;
  return (
    <Sheet title={`${t.name}, ${w.nbs.find((n) => n.id === s.nb)!.name}`} onClose={close}>
      <div className="col" style={{ gap: 18 }}>
        <dl className="mini"><div><dt>מתי ואיפה</dt><dd style={{ fontSize: 16 }}>{s.days.map((d) => DOW[d]).join(" ו")}, {s.hour}, {s.place}</dd></div><div><dt>מפעיל</dt><dd style={{ fontSize: 16 }}>{s.provider}</dd></div><div><dt>רשומים</dt><dd className="num">{s.taken}/{capOf(s)}</dd></div><div><dt>ממתינים</dt><dd className="num">{g.wait}</dd></div><div><dt>מחיר למפגש</dt><dd className="num">{priceOf(s)} ₪<small>{ref ? `המקובל ברשות: ${ref} ₪` : "אין עדיין מספיק מפעילים להשוואה"}</small></dd></div></dl>
        <div className="row wrap"><b className="grow">מקומות בקבוצה</b><Btn aria-label="להוריד מקום" disabled={capOf(s) <= s.taken} onClick={() => act({ t: "svcset", id: s.id, cap: capOf(s) - 1 })}><Icon n="Minus" /></Btn><b className="num" style={{ fontSize: 20 }}>{capOf(s)}</b><Btn aria-label="להוסיף מקום" onClick={() => act({ t: "svcset", id: s.id, cap: capOf(s) + 1 })}><Icon n="Plus" /></Btn></div>
        {g.wait > 0 && <p className="mut">מקום שנוסף עובר למחר לראשון בתור.</p>}
        {s.next ? <p><Tag tone="amber">משתנה ב-{dm(s.until!)}</Tag> הקבוצה החדשה כבר מופיעה ברשימה, והנרשמים יעברו אליה ביום הזה.</p> : <>
        {!s.status && s.hour && <Btn icon="Pencil" onClick={() => setEdit(true)}>לשנות שעה, מקום, מחיר או מפעיל</Btn>}
        {sure ? (
          <div className="ask"><b>לסגור את הקבוצה?</b><p>{s.taken ? `${s.taken} אנשים יעברו למלוות שלהם כפנייה דחופה, כדי לקבל חלופה.` : "אין רשומים."} בתחום הזה יש בשכונה {free} מקומות פנויים.</p><div className="row wrap"><Btn v="bad" onClick={() => { act({ t: "svcset", id: s.id, status: "closed" }); close(); }}>לסגור ולהעביר למלוות</Btn><Btn onClick={() => setSure(false)}>להשאיר</Btn></div></div>
        ) : <div className="row wrap">{s.status === "paused" ? <Btn v="main" onClick={() => act({ t: "svcset", id: s.id, status: "open" })}>לחדש פעילות</Btn> : !s.status && <Btn onClick={() => act({ t: "svcset", id: s.id, status: "paused" })}>להקפיא זמנית</Btn>}<Btn v="bad" onClick={() => setSure(true)}>לסגור</Btn></div>}
        </>}
        {s.status === "paused" && provOf(w, s.provider) && !ready(w, provOf(w, s.provider)!) && <p className="sm mut">אי אפשר לחדש עד שכל המסמכים של המפעיל בתוקף.</p>}
      </div>
    </Sheet>
  );
}
/** שינוי קבוצה מתאריך. מה מותר ומי מושפע מחשב המנוע */
function MoveForm({ w, id, back, close }: { w: World; id: string; back: () => void; close: () => void }) {
  const s = w.services.find((x) => x.id === id)!;
  const [from, setFrom] = useState(w.day + 7);
  const [hour, setHour] = useState(s.hour);
  const [place, setPlace] = useState(s.place);
  const [price, setPrice] = useState(priceOf(s));
  const [pv, setPv] = useState(s.provider);
  const a: Move = { t: "svcmove", id, from, hour, place: place.trim(), provider: pv, ...(price !== priceOf(s) ? { price } : {}) };
  const stop = !place.trim() ? "חסר מקום" : price <= 0 ? "חסר מחיר" : moveBlock(w, a);
  const x = useCalc((y) => changePreview(y, id, hour), [id, hour]);
  return (
    <Sheet title={`שינוי: ${tpl(s).name}`} onClose={close} foot={<><Btn v="main" big disabled={!!stop} onClick={() => { act(a); close(); }}>לשנות מ-{dm(from)}</Btn><Btn v="quiet" onClick={back}>בלי לשנות</Btn></>}>
      <div className="col form">
        <label><b>מאיזה תאריך</b><input type="date" className="inp" min={iso(w.day)} value={iso(from)} onChange={(e) => e.target.value && setFrom(fromIso(e.target.value))} /></label>
        <div className="row"><label className="grow"><b>שעה</b><input type="time" className="inp" value={hour} step={900} onChange={(e) => setHour(e.target.value)} /></label><label className="grow"><b>מחיר למפגש בשקלים</b><input type="number" className="inp" min={1} value={price} onChange={(e) => setPrice(Math.max(0, Math.round(+e.target.value)))} /></label></div>
        <label><b>מקום</b><input type="text" value={place} onChange={(e) => setPlace(e.target.value)} /></label>
        <label><b>מפעיל</b><select value={pv} onChange={(e) => setPv(e.target.value)}>{w.ops.prov.map((p) => <option key={p.id}>{p.name}</option>)}</select></label>
        {stop ? <p role="status"><Tag tone="amber">עוד לא</Tag> {stop}</p> : (
          <div role="status" className="col" style={{ gap: 6 }}>
            <p><b>מ-{dm(from)} {x.enrolled === 1 ? "נרשם אחד יעבור" : `${x.enrolled} נרשמים יעברו`} לקבוצה המעודכנת.</b> מפגשים ותשלומים מלפני התאריך לא משתנים.</p>
            {x.clash.length > 0 && <p><Tag tone="red">התנגשות</Tag> {x.clash.map(fullName).join(", ")}: יש פעילות אחרת באותה שעה. לתאם עם המלווה.</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
function Add({ w, nb, close }: { w: World; nb?: string; close: () => void }) {
  const [to, setTo] = useState(nb ?? w.nbs[0]?.id ?? "");
  const [key, setKey] = useState("gym");
  const [pv, setPv] = useState((w.services.find((s) => s.tpl === "gym") ? w.services.find((s) => s.tpl === "gym")!.provider : w.ops.prov[0]?.name) ?? "");
  const [days, setDays] = useState<number[]>([1]);
  const [hour, setHour] = useState("10:00");
  const [place, setPlace] = useState("");
  const [cap, setCap] = useState(T.gym!.cap);
  const k = tplBy(w, key)!;
  const prod = k.kind === "product";
  const where = place.trim() || (prod ? "אצלך בבית" : "");
  const [price, setPrice] = useState(T.gym!.price);
  const ref = useCalc((x) => refPrice(x, key, x.nbs.find((n) => n.id === to)?.auth), [key, to]);
  const p = provOf(w, pv);
  const setup = !!w.nbs.find((n) => n.id === to)?.setup;
  const miss = p ? DOC_IDS.filter((d) => docState(w, p, d) === "bad") : DOC_IDS;
  const stop = !to ? "קודם מקימים שכונה" : !p ? "קודם מוסיפים מפעיל" : !setup && miss.length ? `אי אפשר לפתוח: ל${pv} חסר ${miss.map((d) => DOCS[d].name).join(", ")}` : !prod && !days.length ? "לבחור יום" : !where ? "חסר מקום" : price <= 0 ? "חסר מחיר" : "";
  return (
    <Sheet title="קבוצה חדשה" onClose={close} foot={<><Btn v="main" big disabled={!!stop} onClick={() => { act({ t: "svcadd", nb: to, tpl: key, provider: pv, days: prod ? [] : days, hour: prod ? "" : hour, place: where, walk: prod ? 0 : 7, cap, start: w.day + 7, ...(price !== k.price ? { price } : {}) }); close(); }}>{setup ? "להוסיף לתוכנית" : `לפתוח ב-${dm(w.day + 7)}`}</Btn>{stop && <span className="sm mut" role="status" style={{ alignSelf: "center" }}>{stop}</span>}</>}>
      <div className="col form">
        <label><b>שכונה</b><select value={to} onChange={(e) => setTo(e.target.value)}>{w.nbs.map((n) => <option key={n.id} value={n.id}>{n.name}{n.setup ? ", בהקמה" : ""}</option>)}</select></label>
        <label><b>סוג שירות</b><select value={key} onChange={(e) => { const n = tplBy(w, e.target.value)!; setKey(n.key); setCap(n.cap); setPrice(n.price); const s = w.services.find((x) => x.tpl === e.target.value); if (s) setPv(s.provider); }}>{[...CAT_IDS, "qol" as const].map((c) => <optgroup key={c} label={CATS[c].name}>{allTpl(w).filter((t) => t.cat === c).map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</optgroup>)}</select></label>
        {k.desc && <p className="sm mut">{k.desc}</p>}
        <label><b>{prod ? "מחיר בשקלים" : "מחיר למפגש בשקלים"}</b><input type="number" className="inp" min={1} value={price} onChange={(e) => setPrice(Math.max(0, Math.round(+e.target.value)))} /><span className="sm mut">{ref ? `המקובל ברשות: ${ref} ₪.${price > ref * 1.25 ? " המחיר הזה יסומן כחריג." : ""}` : `בקטלוג: ${k.price} ₪.`}</span></label>
        <label><b>מפעיל</b><select value={pv} onChange={(e) => setPv(e.target.value)}>{w.ops.prov.map((x) => <option key={x.id}>{x.name}</option>)}</select></label>
        {prod ? <p className="sm mut">מוצר בלי יום ושעה קבועים.</p> : <>
        <div><b>ימים</b><div className="chips" role="group" aria-label="ימים" style={{ marginTop: 6 }}>{[0, 1, 2, 3, 4].map((d) => <button type="button" className="chip" key={d} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())}>{DOW[d]}</button>)}</div></div>
        <div className="row"><label className="grow"><b>שעה</b><input type="time" className="inp" value={hour} step={900} onChange={(e) => setHour(e.target.value)} /></label><label className="grow"><b>מקומות</b><input type="number" className="inp" min={4} max={80} value={cap} onChange={(e) => setCap(+e.target.value)} /></label></div>
        </>}
        <label><b>מקום</b><input type="text" value={place} onChange={(e) => setPlace(e.target.value)} placeholder={prod ? "אצלך בבית" : "המתנ״ס, חדר 2"} /></label>
      </div>
    </Sheet>
  );
}
/** קטלוג השירותים: קובץ מתחיל מהקטלוג המשותף, ממלאים מחירים ומעלים. המנוע בודק כל שורה */
function Catalog({ w }: { w: World }) {
  const [text, setText] = useState("");
  const [broken, setBroken] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const load = async (f: File) => {
    setBroken("");
    try { setText(/\.xls[xm]?$/i.test(f.name) ? await readXlsx(new Uint8Array(await f.arrayBuffer())) : await f.text()); } catch (e) { setText(""); setBroken(e instanceof Error ? e.message : "הקובץ לא נקרא"); }
  };
  const res = text ? checkCatalog(text) : null;
  const ok = res?.lines.flatMap((l) => (l.ok ? [l.ok] : [])) ?? [];
  const bad = res?.lines.filter((l) => !l.ok) ?? [];
  return (
    <>
      <div><h1>{w.catalog?.length ? `${w.catalog.length} סוגי שירות מקובץ` : "עוד לא נקלט קטלוג מקובץ"}</h1><p className="mut">מורידים את הקובץ, ממלאים מחיר רק לשירותים שמפעילים, ומעלים. קבוצה שכבר פתוחה לא משתנה.</p></div>
      <input ref={ref} type="file" accept=".xlsx,.csv,.txt,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} />
      <div className="row wrap"><Save name="קטלוג שירותים" make={catalogFile}>הקובץ מהקטלוג המשותף</Save><Btn v="main" icon="FileUp" onClick={() => ref.current?.click()}>להעלות קובץ</Btn></div>
      {broken && <p role="alert"><Tag tone="red">לא נקרא</Tag> {broken}</p>}
      {res && res.missing.length > 0 && <p role="alert"><Tag tone="red">חסרות עמודות</Tag> {res.missing.join(", ")}</p>}
      {res && !res.missing.length && (
        <section className="card pad col" role="status">
          <p className="row wrap"><Tag tone="green">{ok.length} מוכנים</Tag>{bad.length > 0 && <Tag tone="amber">{bad.length} לא ייקלטו</Tag>}</p>
          {ok.length > 0 && <div className="xs"><table className="tb"><thead><tr><th>שירות</th><th>מחיר</th><th>מקומות</th><th>מאמץ גופני</th></tr></thead><tbody>{ok.map((r) => <tr key={r.code}><td>{r.name}</td><td className="num">{r.price} ₪</td><td className="num">{r.cap}</td><td>{r.body ? "כן" : "לא"}</td></tr>)}</tbody></table></div>}
          {bad.length > 0 && <details><summary className="lnk" style={{ cursor: "pointer" }}>למה לא</summary><ul>{bad.slice(0, 60).map((l) => <li key={l.n} className="sm">שורה {l.n}: {l.errs.join(". ")}</li>)}</ul></details>}
          <div><Btn v="main" big disabled={!ok.length} onClick={() => { act({ t: "catalog", rows: ok }); setText(""); }}>לקלוט {ok.length} סוגים</Btn></div>
        </section>
      )}
      {!!w.catalog?.length && <div className="card xs"><table className="tb"><thead><tr><th>שירות</th><th>תחום</th><th>מחיר</th></tr></thead><tbody>{w.catalog.map((t) => <tr key={t.key}><td><b>{t.name}</b></td><td>{CATS[t.cat].name}</td><td className="num">{t.price} ₪</td></tr>)}</tbody></table></div>}
    </>
  );
}
function Provs({ w }: { w: World }) {
  const [sel, setSel] = useState<string | null>(null);
  const [name, setName] = useState("");
  const cur = w.ops.prov.find((p) => p.id === sel);
  const no = w.ops.prov.filter((p) => !ready(w, p)).length;
  return (
    <>
      <div><h1>{no ? `${no === 1 ? "מפעיל אחד" : `${no} מפעילים`} בלי כל המסמכים` : "לכל המפעילים מסמכים בתוקף"}</h1><p className="mut">מפעיל בלי מסמך בתוקף לא יכול לפתוח קבוצה חדשה, ובלי הסכם לא מאושר לו תשלום.</p></div>
      <div className="card xs"><table className="tb"><thead><tr><th>מפעיל</th>{DOC_IDS.map((d) => <th key={d}>{DOCS[d].name}</th>)}<th>קבוצות</th></tr></thead><tbody>
        {w.ops.prov.slice().sort((a, b) => Number(ready(w, a)) - Number(ready(w, b))).map((p) => <tr key={p.id}><td><button type="button" className="lnk" onClick={() => setSel(p.id)}>{p.name}</button></td>{DOC_IDS.map((d) => { const s = docState(w, p, d); const u = p.docs[d]; return <td key={d}>{s === "ok" ? <span className="row" style={{ gap: 4, color: "var(--ok)" }}><Icon n="Check" s={17} /><span className="sr">בתוקף</span></span> : <Tag tone={s === "bad" ? "red" : "amber"}>{u === undefined ? "חסר" : s === "bad" ? "פג" : `עד ${dm(u)}`}</Tag>}</td>; })}<td className="num">{w.services.filter((s) => s.provider === p.name && !s.status).length}</td></tr>)}
      </tbody></table></div>
      <form className="row wrap" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { act({ t: "prov", name: name.trim() }); setName(""); } }}><label className="grow" style={{ maxWidth: 320 }}><span className="sr">שם מפעיל חדש</span><input type="text" placeholder="שם מפעיל חדש" value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn line" disabled={!name.trim()}>להוסיף מפעיל</button></form>
      {cur && <Prov w={w} p={cur} close={() => setSel(null)} />}
    </>
  );
}
function Prov({ w, p, close }: { w: World; p: Provider; close: () => void }) {
  const ask = (d: DocId) => act({ t: "nag", key: `doc|${p.id}|${d}`, who: p.name, text: `נדרש ${DOCS[d].name} מעודכן` });
  return (
    <Sheet title={p.name} onClose={close}>
      <ul className="col" style={{ gap: 0 }}>{DOC_IDS.map((d) => { const s = docState(w, p, d); const u = p.docs[d]; const n = w.ops.nag[`doc|${p.id}|${d}`]; return (
        <li key={d} style={{ padding: "13px 0", borderBottom: "1px solid var(--line)" }}>
          <div className="row sp wrap"><b>{DOCS[d].name}</b><Tag tone={s === "ok" ? "green" : s === "soon" ? "amber" : "red"}>{u === undefined ? "חסר" : `${s === "bad" ? "פג ב-" : "עד "}${dm(u)}`}</Tag></div>
          <p className="sm mut">{DOCS[d].why}</p>
          {s !== "ok" && <div className="row wrap" style={{ marginTop: 8 }}>{n === undefined ? <Btn onClick={() => ask(d)}>לבקש מהמפעיל</Btn> : <span className="sm mut">בקשה נשלחה</span>}<Btn v="quiet" onClick={() => act({ t: "provdoc", id: p.id, doc: d, until: w.day + 365 })}>התקבל, בתוקף לשנה</Btn></div>}
        </li>); })}</ul>
    </Sheet>
  );
}
