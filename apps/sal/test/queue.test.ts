// התור במכשיר: שתי לשוניות של אותו משתמש לא דורסות זו את זו, ופעולה לא אובדת.
import { describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
// אין רשת
vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));

const stored = () => (JSON.parse(kept.get("sal-left:ronit") ?? "[]") as { a: { pid: string } }[]).map((x) => x.a.pid);

describe("התור במכשיר", () => {
  it("פעולה שלשונית אחרת שמרה נשארת גם אחרי שמירה מהלשונית הזאת", async () => {
    const { net, sendRemote } = await import("../src/link");
    net.me = { id: "ronit", name: "רונית", role: "companion", comp: "c1" };
    net.offline = true;
    sendRemote({ t: "noanswer", pid: "p1" }, () => {});
    const other = { id: "11111111-1111-1111-1111-111111111111", a: { t: "noanswer", pid: "p2" }, u: "ronit", from: 0, made: [] };
    kept.set("sal-left:ronit", JSON.stringify([...JSON.parse(kept.get("sal-left:ronit")!), other]));
    sendRemote({ t: "noanswer", pid: "p3" }, () => {});
    expect(stored().sort()).toEqual(["p1", "p2", "p3"]);
  });
});
