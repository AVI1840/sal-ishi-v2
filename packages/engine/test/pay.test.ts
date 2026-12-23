// רכזת שכונה לא מקבלת את אישורי התשלום, ולכן המסך שלה לא טוען שמשהו מחכה לאישור.
import { describe, expect, it } from "vitest";
import { view } from "../src/access";
import { jobs, seesPay } from "../src/ops";
import { world } from "@sal-ishi/practice/today";
import { USERS } from "@sal-ishi/practice/users";

const u = (id: string) => USERS.find((x) => x.id === id)!;

describe("אישורי תשלום", () => {
  const w = world(new Date("2026-12-23T10:00:00"));
  it("מי שמאשר רואה את המצב, ויש לו משימה על מה שמחכה", () => {
    for (const id of ["fin", "ops"]) expect(seesPay(view(w, u(id))), id).toBe(true);
    expect(jobs(view(w, u("ops"))).some((j) => j.kind === "pay")).toBe(true);
  });
  it("רכזת שכונה: בלי נתוני אישור, ובלי משימה או טענה שמשהו מחכה", () => {
    const v = view(w, u("ops-pz"));
    expect(v.ops.pay).toEqual({});
    expect(seesPay(v)).toBe(false);
    expect(jobs(v).some((j) => j.kind === "pay")).toBe(false);
  });
});
