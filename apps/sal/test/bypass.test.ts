// מצב שני: גרסת הדפדפן עצמה, עם השמירה במכשיר.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { World } from "@sal-ishi/engine/types";
import { attempts, keep, NOW, type Mode } from "../../../packages/engine/test/bypass";
import { SAID } from "../../../packages/engine/test/bypass.said";

// אותם נתונים כמו בשני המצבים האחרים
vi.mock("@sal-ishi/practice/today", async (real) => {
  const { world } = await real<typeof import("@sal-ishi/practice/today")>();
  const { legacy, NOW } = await import("../../../packages/engine/test/bypass.data");
  return { world: () => legacy(world(NOW)) };
});
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
vi.stubGlobal("addEventListener", () => {});

let P: typeof import("../src/practice");
let net: (typeof import("../src/link"))["net"];
let act: (typeof import("../src/store"))["act"];
let release: (typeof import("../src/store"))["release"];
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  P = await import("../src/practice");
  net = (await import("../src/link")).net;
  ({ act, release } = await import("../src/store"));
  P.start();
}, 60_000);

const logged = () => (JSON.parse([...kept.values()].at(-1) ?? "{}") as { log?: unknown[] }).log?.length ?? 0;
const browser: Mode = {
  // release: כאילו עברו 10 השניות שבהן מלווה יכולה לבטל
  act: async (u, a) => { P.enter(u); act(a); release(); return { ok: !net.error, say: net.error || net.done }; },
  twice: async (u, a) => [await browser.act(u, a), await browser.act(u, a)],
  read: async () => { P.enter("ops"); return structuredClone(net.world) as World; },
  events: async () => logged(),
};

describe("הודעה אחרי פעולה", () => {
  it("צפייה בתיק נרשמת ביומן בלי להקפיץ הודעה", () => {
    P.enter("ronit");
    const pid = net.world!.people[0]!.id;
    const before = net.said;
    act({ t: "view", pid });
    expect([net.error, net.said]).toEqual(["", before]);
  });
});

describe("ניסיונות עקיפה, בגרסת הדפדפן", () => {
  it("כולם נחסמים, עם אותן תשובות, בלי שנרשם דבר", async () => {
    const xs = await attempts(browser);
    keep("browser", xs);
    expect(xs.map((x) => [x.n, x.say])).toEqual(SAID);
    expect(xs.map((x) => x.added)).toEqual(SAID.map(() => 0));
    expect(logged()).toBeGreaterThan(0);
  }, 60_000);
});
