// חיפוש אדם מכל מסך, וחיוג בלחיצה. מוצא רק מתוך מי שהמשתמש כבר רואה, וגם בלי רשת.
import { useState } from "react";
import { full } from "@sal-ishi/engine/core";
import { findPeople } from "@sal-ishi/engine/search";
import type { World } from "@sal-ishi/engine/types";
import { go } from "../nav";
import { Btn, Sheet } from "./kit";
import { Dial } from "./Dial";

export function Finder({ w, close }: { w: World; close: () => void }) {
  const [q, setQ] = useState("");
  const xs = findPeople(w.people, q);
  return (
    <Sheet title="חיפוש אדם" onClose={close}>
      <div className="col">
        <label><span className="sr">שם, טלפון או כתובת</span><input type="search" className="inp" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="שם, טלפון או כתובת" /></label>
        <p className="sm mut" role="status">{q.trim().length < 2 ? "שני תווים לפחות" : xs.length === 1 ? "אדם אחד" : `${xs.length} אנשים`}</p>
        <ul className="found">
          {xs.slice(0, 20).map((p) => (
            <li key={p.id} className="row sp wrap">
              <span><b>{full(p)}</b><br /><span className="sm mut" dir="ltr">{p.phone}</span></span>
              <span className="row"><Dial phone={p.phone} /><Btn onClick={() => { close(); go(`companion-people_${p.id}`); }}>לתיק</Btn></span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
