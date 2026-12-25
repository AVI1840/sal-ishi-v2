// כניסה בקישור אישי: קוד לטלפון, ומקלידים אותו.
import { useState } from "react";
import { linkEnter, linkSend } from "../link";
import { Btn, Mark } from "./kit";

export function Personal({ token, auth, done }: { token: string; auth: string; done: () => void }) {
  const [hint, setHint] = useState("");
  const [code, setCode] = useState("");
  const [said, setSaid] = useState("");
  const fail = (e: { say?: string }) => setSaid(e.say ?? "אין חיבור. לנסות שוב");
  const send = () => { setSaid(""); void linkSend(token, auth).then((x) => setHint(x.hint)).catch(fail); };
  const enter = () => { setSaid(""); void linkEnter(token, code, auth).then(done).catch(fail); };
  return (
    <main className="gate login"><div className="in"><div><Mark s={52} /><h1>הסל האישי</h1>
      {!hint ? <p>כדי להיכנס נשלח קוד לטלפון שרשום אצלנו.</p> : <p role="status">שלחנו קוד לטלפון שמסתיים ב-<bdi>{hint}</bdi>.</p>}</div>
      {!hint ? <Btn v="main" big wide onClick={send}>לשלוח לי קוד</Btn> : (
        <form className="col" onSubmit={(e) => { e.preventDefault(); enter(); }}>
          <label className="col"><b>הקוד שקיבלת</b><input className="inp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></label>
          <Btn v="main" big wide type="submit" disabled={code.length !== 6}>להיכנס</Btn>
          <Btn v="quiet" type="button" onClick={send}>לשלוח קוד חדש</Btn>
        </form>
      )}
      {said && <p role="alert">{said}</p>}
    </div></main>
  );
}
