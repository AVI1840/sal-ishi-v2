// גרסת הקישור מול אותן בדיקות של המנוע והשרת, ומי רואה מה.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { may } from "@sal-ishi/engine/access";
import { compNow, svcOf } from "@sal-ishi/engine/core";
import { needs } from "@sal-ishi/engine/metrics";
import { reqs, sugs } from "@sal-ishi/engine/policy";
import { jobs, payments } from "@sal-ishi/engine/ops";
import { queue } from "@sal-ishi/engine/triage";
import { monthStart, wd } from "@sal-ishi/engine/util";
import { practice } from "@sal-ishi/practice/practice";
import { contract } from "../../../packages/engine/test/step.contract";
import * as Lucide from "lucide-react";
import { KEY, Local } from "../src/local";
import { ICONS } from "../src/ui/icons";

const P = practice();
const day0 = JSON.stringify(P.world());
const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const U = Object.fromEntries(P.users.map((u) => [u.id, u]));

describe("שלב אחד לכל פעולה: הדפדפן", () => contract(async () => {
  const b = box();
  let x = new Local(day0, b);
  return { act: async (u, a, id) => x.act(u, a, id), world: () => x.world, events: async () => x.events, rebuild: async () => { x = new Local(day0, b); } };
}));

describe("אחסון", () => {
  it("בשמות שהגרסה הקודמת לא משתמשת בהם", () => {
    const names = (dir: string, fs_: string[]) => fs_.flatMap((f) => [...fs.readFileSync(new URL(`${dir}/${f}`, import.meta.url), "utf8").matchAll(/"(sal-[a-z0-9-]+)"/g)].map((m) => m[1]!));
    const mine = names("../src", ["local.ts", "link.ts", "store.ts"]), old = names("../../live/src", ["store.ts", "link.ts"]);
    expect(mine.length).toBe(3);
    expect(old.length).toBeGreaterThan(1);
    expect(mine.filter((n) => old.includes(n))).toEqual([]);
  });
  it("יציאה וכניסה בתפקיד אחר משאירות את מה שנרשם, והתחלה מחדש מוחקת אותו", () => {
    const b = box();
    const x = new Local(day0, b);
    const pid = U.citizen!.pid!;
    x.act(U.citizen!, { t: "callback", pid });
    const again = new Local(day0, b);
    expect(again.events.length).toBe(1);
    expect(again.view(U.companion!).people.find((p) => p.id === pid)!.callback).toBeDefined();
    again.restart();
    expect(b.getItem(KEY)).toBeNull();
    expect(JSON.stringify(again.world)).toBe(day0);
  });
  it("אחסון פגום או חסום לא עוצר את המסך", () => {
    expect(new Local(day0, { ...box(), getItem: () => "{" }).events).toEqual([]);
    const x = new Local(day0, { ...box(), setItem: () => { throw new Error("full"); } });
    expect(x.act(U.citizen!, { t: "callback", pid: U.citizen!.pid! }).ok).toBe(true);
  });
});

describe("כל אחד רואה רק את התפקיד שלו, ויש לו עבודה להיום", () => {
  const x = new Local(day0, box());
  const v = (id: string) => x.view(U[id]!);
  it("אזרח: רק התיק שלו", () => { const w = v("citizen"); expect(w.people.map((p) => p.id)).toEqual([U.citizen!.pid]); expect(w.people[0]!.enr.filter((e) => e.status === "active").length).toBeGreaterThan(1); });
  it("מלווה: רק האנשים שלה, ויש למי להתקשר", () => { const w = v("companion"); expect(w.people.every((p) => compNow(w, p) === U.companion!.comp)).toBe(true); expect(queue(w, U.companion!.comp!).length).toBeGreaterThan(0); });
  it("מפעיל: רק הקבוצות שלו, ויש מפגש או אספקה היום", () => { const w = v("provider"); expect(w.services.every((s) => s.provider === U.provider!.prov)).toBe(true); expect(w.people.every((p) => p.enr.every((e) => svcOf(w, e.svc).provider === U.provider!.prov))).toBe(true); expect(w.services.some((s) => s.hour && s.days.includes(wd(w.day))) || w.people.some((p) => p.enr.some((e) => e.order !== undefined))).toBe(true); });
  it("רכזת: רק השכונה שלה, ויש משימות להיום", () => { const w = v("coordinator"); expect(new Set(w.people.map((p) => p.nb))).toEqual(new Set(U.coordinator!.nbs)); expect(jobs(w).some((j) => j.when === 0)).toBe(true); });
  it("ניהול: משימות להיום", () => expect(jobs(v("ops")).some((j) => j.when === 0)).toBe(true));
  it("בקרה כספית: תשלומים, בלי אף אדם", () => { const w = v("fin"); expect(w.people.some((p) => p.first)).toBe(false); expect(payments(w, monthStart(monthStart(w.day) - 1)).length).toBeGreaterThan(0); });
  it("הגורם המקצועי: בקשות והצעות, ורק מי שיש עליו בקשה פתוחה", () => { const w = v("prof"); const ask = new Set(w.ops.req!.filter((r) => r.st === "open").map((r) => r.pid)); expect(w.people.every((p) => ask.has(p.id) && !p.enr.length)).toBe(true); expect(reqs(w).length + sugs(w).length).toBeGreaterThan(0); });
  it("מטה: החלטות פתוחות, בלי אף אדם", () => { const w = v("state"); expect(w.people).toEqual([]); expect(needs(w).length).toBeGreaterThan(0); });
  it("אף תפקיד לא מזיז את הזמן", () => { for (const u of P.users) expect(x.act(u, { t: "tick", days: 1 }).ok, u.id).toBe(false); expect(may(x.world, U.state!, { t: "tick", days: 1 })).toBe(false); });
});

describe("המסלול המודרך נפרד", () => {
  it("אין בו מעבר למסכי העבודה, ואין בהם מעבר אליו", () => {
    const show = fs.readdirSync(new URL("../../show/src", import.meta.url)).filter((f) => /\.tsx?$/.test(f)).map((f) => fs.readFileSync(new URL(`../../show/src/${f}`, import.meta.url), "utf8")).join("\n");
    expect(/href=|location\.|window\.open|apps\/sal|לפי תפקיד<|ישר למערכת/.exec(show)?.[0]).toBeUndefined();
    expect(/apps\/show|@sal-ishi\/show/.exec(["App.tsx", "store.ts", "link.ts", "nav.ts"].map((f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n"))).toBeNull();
  });
});

describe("אותם מסכים בשני מצבי ההרצה", () => {
  it("רק החיבור, תפריט המשתמש וניהול המשתמשים יודעים אם יש שרת", () => {
    const all = (d: string): string[] => fs.readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${d}/${f.name}`] : []));
    const src = all("../src").map((f) => [f.replace("../src/", ""), fs.readFileSync(new URL(f, import.meta.url), "utf8")] as const);
    expect(src.filter(([, t]) => /REMOTE|VITE_API/.test(t)).map(([f]) => f).sort()).toEqual(["App.tsx", "link.ts", "manage/Manage.tsx", "store.ts"]);
    expect(src.filter(([, t]) => /\.agg\b/.test(t)).map(([f]) => f)).toEqual([]);
  });
});

describe("סמלים", () => {
  it("כל סמל שהמסך או המנוע מבקשים נמצא ברשימה", () => {
    const all = (d: URL): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(new URL(`${f.name}/`, d)) : /\.tsx?$/.test(f.name) && f.name !== "icons.ts" ? [fs.readFileSync(new URL(f.name, d), "utf8")] : []));
    const text = [...all(new URL("../src/", import.meta.url)), ...all(new URL("../../../packages/engine/src/", import.meta.url))].join("\n");
    const used = new Set([...text.matchAll(/["'`]([A-Z][A-Za-z0-9]+)["'`]/g)].map((m) => m[1]!).filter((n) => n in Lucide));
    expect(used.size).toBeGreaterThan(40);
    expect([...used].filter((n) => !(n in ICONS))).toEqual([]);
  });
});
