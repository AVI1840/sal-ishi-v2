// אימות מדגמי: כמה הגעות שנבחרו, ושאלה אחת על כל אחת.
import { useState } from "react";
import { full, say, svcOf, tpl } from "@sal-ishi/engine/core";
import type { World } from "@sal-ishi/engine/types";
import { DOW, dm, wd } from "@sal-ishi/engine/util";
import { pending } from "@sal-ishi/engine/verify";
import { myComp } from "../me";
import { act, useCalc } from "../store";
import { Btn, Sheet } from "../ui/kit";

export function Verify({ w }: { w: World }) {
  const list = useCalc((x) => pending(x, myComp() ?? ""));
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  return (
    <>
      <button type="button" className="qi" data-verify onClick={() => setOpen(true)} style={{ display: "flex", justifyContent: "space-between" }}>
        <b>{list.length === 1 ? "הגעה אחת לאימות" : `${list.length} הגעות לאימות`}</b><span className="mut sm">לשאול בשיחה</span>
      </button>
      {open && <Sheet title="אימות הגעות" onClose={() => setOpen(false)}>
        <p className="mut sm" style={{ marginBottom: 10 }}>ההגעות נבחרו באקראי. שואלים את האדם, ורושמים מה נאמר. אם לא בטוח, לא מסמנים.</p>
        <ul className="sessions">{list.map((x) => {
          const p = w.people.find((y) => y.id === x.pid)!;
          const s = svcOf(w, x.svc);
          const answer = (came: boolean) => act({ t: "verify", pid: x.pid, eid: x.eid, svc: x.svc, day: x.day, came });
          return <li key={`${x.svc}|${x.day}|${x.eid}`}>
            <span><b>{full(p)}</b>, {tpl(s).short}, יום {DOW[wd(x.day)]} {dm(x.day)}</span>
            <span className="row wrap"><Btn onClick={() => answer(true)}>{say(p, "היה שם", "הייתה שם")}</Btn><Btn v="quiet" onClick={() => answer(false)}>{say(p, "לא היה", "לא הייתה")}</Btn></span>
          </li>;
        })}</ul>
      </Sheet>}
    </>
  );
}
