// גרסת הקישור: המערכת כולה בדפדפן הזה, על נתוני תרגול. אותו שלב, אותן הרשאות ואותה תצוגה כמו בשרת.
import { view, type User } from "@sal-ishi/engine/access";
import { redo, step, type Answer, type Event, type Identity } from "@sal-ishi/engine/step";
import type { Action, World } from "@sal-ishi/engine/types";

/** שם האחסון שונה מזה של הגרסה הקודמת, כדי שהשתיים לא יקראו זו את הנתונים של זו */
export const KEY = "sal-ishi-field-1";
interface Saved { events: Event[]; names: Identity[] }
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class Local {
  world!: World;
  events: Event[] = [];
  private names = new Map<string, Identity>();
  private who = (ext: string) => this.names.get(ext);
  /** day0: עולם התרגול ביום הפתיחה */
  constructor(private readonly day0: string, private readonly store: Store) { this.load(); }

  /** נשמר רק היומן. טעינה מריצה אותו שוב על יום הפתיחה, ולכן כל החלונות במכשיר רואים אותו דבר */
  load() {
    let s: Saved = { events: [], names: [] };
    try { s = { ...s, ...(JSON.parse(this.store.getItem(KEY) ?? "{}") as Partial<Saved>) }; } catch { /* אחסון חסום או פגום: מתחילים מיום הפתיחה */ }
    this.world = JSON.parse(this.day0) as World;
    this.names = new Map(s.names.map((x) => [x.ext, x]));
    this.events = [];
    for (const e of s.events) {
      try { redo(this.world, e.action, this.who); } catch { break; }
      this.events.push(e);
    }
  }
  private save() {
    try { this.store.setItem(KEY, JSON.stringify({ events: this.events, names: [...this.names.values()] } satisfies Saved)); } catch { /* אין אחסון: ממשיכים בזיכרון */ }
  }
  act(u: User, a: Action, id: string = crypto.randomUUID()): Answer {
    const old = this.events.find((e) => e.id === id);
    if (old) return { ok: true, event: old };
    return step(this.world, u, a, id, {
      who: this.who,
      record: (e, ids) => {
        for (const x of ids) if (!this.names.has(x.ext)) this.names.set(x.ext, x);
        // עותק: מה שנרשם לא משתנה גם אם המסך ממשיך לערוך את אותו אובייקט
        this.events.push(structuredClone(e));
        this.save();
      },
    });
  }
  view(u: User): World { return view(this.world, u); }
  /** חזרה ליום הפתיחה */
  restart() {
    try { this.store.removeItem(KEY); } catch { /* אין מה למחוק */ }
    this.load();
  }
}
