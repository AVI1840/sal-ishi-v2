// פתיחת משתמשים מקובץ: קודם רואים מה ייפתח ומה לא תקין, ואז מאשרים.
import { useRef, useState } from "react";
import type { World } from "@sal-ishi/engine/types";
import { checkUsers, userTemplate } from "@sal-ishi/engine/userfile";
import { SAID, saveFile } from "../files";
import { net, saveUsers, type Row } from "../link";
import { Btn, Sheet } from "../ui/kit";
import { readXlsx } from "../xlsx";

export function UserFile({ w, xs, close, done }: { w: World; xs: Row[]; close: () => void; done: (n: number) => void }) {
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const load = async (f: File) => {
    setSaid("");
    try {
      setText(/\.xls[xm]?$/i.test(f.name) ? await readXlsx(new Uint8Array(await f.arrayBuffer())) : await f.text());
    } catch (e) {
      setText("");
      setSaid(e instanceof Error ? e.message : "הקובץ לא נקרא");
    }
  };
  const res = text ? checkUsers(w, text, xs, net.me?.id ?? "") : null;
  const go = res?.lines.flatMap((l) => (l.row && l.state !== "same" ? [l.row] : [])) ?? [];
  const bad = res?.lines.filter((l) => l.why) ?? [];
  const n = (s: string) => res?.lines.filter((l) => l.state === s).length ?? 0;
  const save = () => {
    setBusy(true);
    void saveUsers(go).then((x) => done(x.saved)).catch(() => { setBusy(false); setSaid("השמירה לא התקבלה, ואף משתמש לא נפתח. לנסות שוב"); });
  };
  return (
    <Sheet title="פתיחת משתמשים מקובץ" onClose={close} foot={<Btn v="main" big wide disabled={!go.length || busy} onClick={save}>{go.length ? `לפתוח ${go.length} משתמשים` : "אין מה לפתוח"}</Btn>}>
      <div className="col">
        <p className="mut">קובץ Excel או CSV. העמודות: מזהה, שם, תפקיד, מלווה, מפעיל, שכונות, הרשאות. את המלוות והמפעילים מוסיפים קודם במערכת.</p>
        <input ref={ref} type="file" accept=".xlsx,.csv,.txt,.tsv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} />
        <div className="row wrap"><Btn icon="FileUp" onClick={() => ref.current?.click()}>לבחור קובץ</Btn><Btn v="quiet" onClick={() => void saveFile("תבנית-משתמשים.csv", userTemplate(w)).then((x) => setSaid(SAID[x]))}>להוריד תבנית</Btn></div>
        {said && <p role="status">{said}</p>}
        {res && (res.missing.length ? <p role="alert">חסרות עמודות: {res.missing.join(", ")}</p> : <>
          <p role="status"><b>{n("new")} חדשים, {n("update")} עדכונים</b>, {n("same")} בלי שינוי, {bad.length} לא תקינים.</p>
          {bad.length > 0 && <ul className="sessions">{bad.slice(0, 50).map((l) => <li key={l.n}><span>שורה {l.n}{l.name ? `, ${l.name}` : ""}</span><span className="mut">{l.why}</span></li>)}</ul>}
          {bad.length > 50 && <p className="mut sm">ועוד {bad.length - 50}.</p>}
        </>)}
      </div>
    </Sheet>
  );
}
