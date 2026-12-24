// מצב ראשון: ישירות על השלב של המנוע.
import { describe, expect, it } from "vitest";
import { view, type User } from "../src/access";
import { step, type Book, type Identity } from "../src/step";
import { USERS } from "@sal-ishi/practice/users";
import { attempts, keep, seed, type Mode } from "./bypass";
import { SAID } from "./bypass.said";

function engine(): Mode {
  const w = seed();
  const names = new Map<string, Identity>();
  let n = 0;
  const book: Book = { who: (x) => names.get(x), record: () => { n++; } };
  const user = (id: string) => USERS.find((u) => u.id === id) as User;
  const act: Mode["act"] = async (u, a) => { const r = step(w, user(u), a, book); return { ok: r.ok, say: r.say }; };
  return { act, twice: async (u, a) => [await act(u, a), await act(u, a)], read: async () => view(w, user("ops")), events: async () => n };
}

describe("ניסיונות עקיפה, במנוע", () => {
  it("כולם נחסמים, עם אותן תשובות, בלי שנרשם דבר", async () => {
    const xs = await attempts(engine());
    keep("engine", xs);
    expect(xs.map((x) => [x.n, x.say])).toEqual(SAID);
    expect(xs.map((x) => x.added)).toEqual(SAID.map(() => 0));
  }, 60_000);
});
