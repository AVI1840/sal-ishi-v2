// גרסת הדפדפן: כל אחד רואה רק את התפקיד שלו, ויש לו עבודה להיום.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { compNow, svcOf } from "@sal-ishi/engine/core";
import { needs } from "@sal-ishi/engine/metrics";
import { jobs, payments } from "@sal-ishi/engine/ops";
import { reqs, sugs } from "@sal-ishi/engine/policy";
import { queue } from "@sal-ishi/engine/triage";
import type { World } from "@sal-ishi/engine/types";
import { monthStart, wd } from "@sal-ishi/engine/util";
import { USERS } from "@sal-ishi/practice/users";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
vi.stubGlobal("addEventListener", () => {});

const U = Object.fromEntries(USERS.map((u) => [u.id, u]));
let P: typeof import("../src/practice");
let net: (typeof import("../src/link"))["net"];
let act: (typeof import("../src/store"))["act"];
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-23T10:00:00"));
  P = await import("../src/practice");
  net = (await import("../src/link")).net;
  act = (await import("../src/store")).act;
  P.start();
}, 60_000);
const as = (id: string): World => (P.enter(id), net.world!);

describe("כל אחד רואה רק את התפקיד שלו, ויש לו עבודה להיום", () => {
  it("אפשר להיכנס בתשעה תפקידים", () => expect(P.roles().map((r) => r.id)).toEqual(["ronit", "studio", "ops-pz", "fin", "fin2", "ops", "prof", "state", "haim"]));
  it("אזרח: רק התיק שלו", () => {
    const w = as("haim");
    expect(w.people.map((p) => p.id)).toEqual([U.haim!.pid]);
    expect(w.people[0]!.enr.some((e) => e.status === "active")).toBe(true);
  });
  it("מלווה: רק האנשים שלה, ויש למי להתקשר", () => {
    const w = as("ronit");
    expect(w.people.every((p) => compNow(w, p) === U.ronit!.comp)).toBe(true);
    expect(queue(w, U.ronit!.comp!).length).toBeGreaterThan(0);
  });
  it("מפעיל: רק הקבוצות שלו, ויש מפגש היום", () => {
    const w = as("studio");
    expect(w.services.every((s) => s.provider === U.studio!.prov)).toBe(true);
    expect(w.people.every((p) => p.enr.every((e) => svcOf(w, e.svc).provider === U.studio!.prov))).toBe(true);
    expect(w.services.some((s) => s.hour && s.days.includes(wd(w.day)))).toBe(true);
  });
  it("רכזת: רק השכונה שלה, ויש משימות להיום", () => {
    const w = as("ops-pz");
    expect(new Set(w.people.map((p) => p.nb))).toEqual(new Set(U["ops-pz"]!.nbs));
    expect(jobs(w).some((j) => j.when === 0)).toBe(true);
  });
  it("מטה: משימות להיום", () => expect(jobs(as("ops")).some((j) => j.when === 0)).toBe(true));
  it("בקרה כספית: תשלומים, בלי שמות", () => {
    const w = as("fin");
    expect(w.people.some((p) => p.first)).toBe(false);
    expect(payments(w, monthStart(monthStart(w.day) - 1)).length).toBeGreaterThan(0);
  });
  it("הגורם המקצועי: בקשות והצעות, ורק מי שיש עליו בקשה פתוחה", () => {
    const w = as("prof");
    const ask = new Set((w.ops.req ?? []).filter((r) => r.st === "open").map((r) => r.pid));
    expect(w.people.every((p) => ask.has(p.id) && !p.enr.length)).toBe(true);
    expect(reqs(w).length + sugs(w).length).toBeGreaterThan(0);
  });
  it("מדינה: החלטות פתוחות, בלי אף אדם", () => {
    const w = as("state");
    expect(w.people).toEqual([]);
    expect(needs(w).length).toBeGreaterThan(0);
  });
  it("אף תפקיד לא מזיז את הזמן", () => {
    for (const { id } of P.roles()) {
      const day = as(id).day;
      act({ t: "tick", days: 1 });
      expect(net.world!.day, id).toBe(day);
      expect(net.error, id).not.toBe("");
    }
  });
});
