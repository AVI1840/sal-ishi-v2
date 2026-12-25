// קישור אישי לאזרח: נותנים אותו למי שרוצה. הכניסה עצמה דורשת גם קוד שנשלח לטלפון הרשום.
import { useState } from "react";
import { say } from "@sal-ishi/engine/core";
import type { Person } from "@sal-ishi/engine/types";
import { invite } from "../link";
import { Btn, Sheet } from "./kit";

export function Invite({ p }: { p: Person }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [said, setSaid] = useState("");
  const go = (off: boolean) => void invite(p.id, off).then((x) => {
    setUrl(x.path ? location.origin + x.path : "");
    setSaid(off ? "הגישה נסגרה" : "");
  }).catch((e: { say?: string }) => setSaid(e.say ?? "אין חיבור. לנסות שוב"));
  return (
    <>
      <Btn v="quiet" icon="Link" onClick={() => { setOpen(true); setUrl(""); setSaid(""); }}>קישור אישי</Btn>
      {open && <Sheet title={`קישור אישי, ${p.first}`} onClose={() => setOpen(false)}>
        <div className="col">
          <p>{say(p, "שואלים אותו אם הוא רוצה. דרך הקישור הוא רואה מה השבוע, מודיע \"לא אגיע\" ומבקש שיחה.", "שואלים אותה אם היא רוצה. דרך הקישור היא רואה מה השבוע, מודיעה \"לא אגיע\" ומבקשת שיחה.")} בכל כניסה נשלח קוד לטלפון שבתיק.</p>
          <div className="row wrap"><Btn v="main" onClick={() => go(false)}>{url ? "ליצור קישור חדש" : "ליצור קישור"}</Btn><Btn onClick={() => go(true)}>לסגור גישה</Btn></div>
          {url && <label className="col"><span>להעתיק ולשלוח. קישור חדש מבטל את הקודם.</span><input type="text" className="inp" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} /></label>}
          {said && <p role="status"><b>{said}</b></p>}
        </div>
      </Sheet>}
    </>
  );
}
