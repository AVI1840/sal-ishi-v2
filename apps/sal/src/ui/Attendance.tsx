// רישום נוכחות, אותו רכיב למפעיל ולרכזת: קודם כמה אנשים בחדר, אחר כך שמות.
// מה מותר ומה חסר מגיע מהמנוע. המסך לא מחשב.
import { useState } from "react";
import { away, countBlock, rosterOn, sameCount, session } from "@sal-ishi/engine/attendance";
import { full, svcOf } from "@sal-ishi/engine/core";
import type { World } from "@sal-ishi/engine/types";
import { act } from "../store";
import { Btn, Icon } from "./kit";

/** report: דיווח ראשון. fix: תיקון באותו יום. ask: בקשה לרכזת. ops: הרכזת רושמת או מתקנת */
export type Mode = "report" | "fix" | "ask" | "ops";

export function Attendance({ w, svc, day, mode, done }: { w: World; svc: string; day: number; mode: Mode; done?: () => void }) {
  const s = svcOf(w, svc);
  const rec = session(w, svc, day);
  const roster = rosterOn(w, svc, day);
  const [came, setCame] = useState<string[]>(rec?.came ?? []);
  const [guests, setGuests] = useState(rec?.guests ?? 0);
  const [room, setRoom] = useState(rec ? String(rec.n) : "");
  const [why, setWhy] = useState("");
  const n = room === "" ? null : Number(room);
  const count = { n: n ?? 0, came, guests };
  const needWhy = mode !== "report";
  const missing = n === null ? "לכתוב כמה אנשים בחדר"
    : countBlock(w, s, day, count, rec?.came) ?? (rec && sameCount(rec, count) ? "עוד לא שונה דבר" : needWhy && !why.trim() ? "לכתוב למה" : null);
  const send = () => {
    const x = { svc, day, n: count.n, came, guests };
    if (mode === "ask") act({ t: "fixask", ...x, why });
    else if (rec) act({ t: "fix", ...x, rev: rec.rev, why });
    else act({ t: "report", ...x, ...(mode === "ops" ? { why } : {}) });
    done?.();
  };
  const set = (v: number) => setRoom(String(Math.max(0, v)));
  return (
    <div className="col att">
      <div className="row wrap"><label className="row" htmlFor={`room-${svc}-${day}`}><b>כמה אנשים בחדר</b></label>
        <div className="row count"><Btn onClick={() => set((n ?? 0) - 1)} disabled={!n} aria-label="פחות אחד">-</Btn><input id={`room-${svc}-${day}`} className="inp num" type="number" inputMode="numeric" min={0} value={room} onChange={(e) => setRoom(e.target.value.replace(/\D/g, "").slice(0, 3))} /><Btn onClick={() => set((n ?? 0) + 1)} aria-label="עוד אחד">+</Btn></div>
      </div>
      <div className="names">
        {roster.map(({ p, e }) => {
          const told = e.att.some((a) => a[0] === day && a[1] === "cancelled");
          const off = (told || away(p, day)) && !came.includes(e.id);
          const on = came.includes(e.id);
          return (
            <button type="button" key={e.id} role="checkbox" aria-checked={on} disabled={off} className="opt sq" onClick={() => setCame(on ? came.filter((x) => x !== e.id) : [...came, e.id])}>
              <i className="k">{on && <Icon n="Check" s={14} />}</i><b>{full(p)}</b>{(off || e.buddy) && <span className="sm">{off ? "הודיעו שלא יגיעו" : `מגיעים יחד עם ${e.buddy}`}</span>}
            </button>
          );
        })}
      </div>
      <div className="row wrap"><Btn v="quiet" icon="UserPlus" onClick={() => setGuests(guests + 1)}>הגיע מישהו שלא רשום</Btn>{guests > 0 && <><span className="tag blue">{guests === 1 ? "אורח אחד" : `${guests} אורחים`}</span><Btn v="quiet" onClick={() => setGuests(guests - 1)}>להוריד אורח</Btn></>}</div>
      {needWhy && <label className="col" style={{ gap: 6 }}><b>{mode === "ops" && !rec ? "למה רושמים במקום המפעיל" : "מה קרה"}</b><input type="text" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} /></label>}
      <div className="send">
        <p role="status"><b className="num">סומנו {came.length + guests} מתוך {n ?? "?"}</b>{missing && <span className="mut sm"> {missing}</span>}</p>
        <Btn v="main" big disabled={!!missing} onClick={send}>{mode === "ask" ? "לשלוח לרכזת" : rec ? "לשמור תיקון" : "לשלוח"}</Btn>
      </div>
    </div>
  );
}
