// רשימת היום של המלווה: מי שכבר שוחחו איתו היום לא חוזר אליה.
import { describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { today } from "../src/triage";
import { apply } from "../src/world";

describe("שמונה שיחות ברצף", () => {
  it("אחרי כל שיחה עולה אדם אחר, ומי שטופל לא חוזר באותו יום", () => {
    const w = world(new Date("2026-12-28T10:00:00"));
    const done: string[] = [];
    for (let i = 0; i < 8; i++) {
      const x = today(w, "pz-c0").first[0]!;
      expect(done, x.title).not.toContain(x.p.id);
      done.push(x.p.id);
      apply(w, { t: "talk", pid: x.p.id, note: "הכול בסדר", barriers: [], fixes: [], consent: "voice" });
    }
    const left = today(w, "pz-c0");
    expect([...left.first, ...left.rest].filter((i) => done.includes(i.p.id))).toEqual([]);
  });
  it("בקשה לשיחה שהגיעה אחרי השיחה חוזרת לרשימה", () => {
    const w = world(new Date("2026-12-28T10:00:00"));
    const x = today(w, "pz-c0").first[0]!;
    apply(w, { t: "talk", pid: x.p.id, note: "הכול בסדר", barriers: [], fixes: [], consent: "voice" });
    apply(w, { t: "callback", pid: x.p.id });
    expect(today(w, "pz-c0").first.some((i) => i.p.id === x.p.id && i.r === "callback")).toBe(true);
  });
}, 60_000);
