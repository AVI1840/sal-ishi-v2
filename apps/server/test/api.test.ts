import { execFileSync } from "node:child_process";
import { createHash, createSign, generateKeyPairSync, randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { may, touches, view, type User } from "@sal-ishi/engine/access";
import { compNow, recorded } from "@sal-ishi/engine/core";
import { checkFile, sample } from "@sal-ishi/engine/intake";
import { byNb, needs, works } from "@sal-ishi/engine/metrics";
import { gaps, payments, spread, unassigned } from "@sal-ishi/engine/ops";
import { monthStart } from "@sal-ishi/engine/util";
import { create } from "@sal-ishi/practice/sim";
import { STORY_USERS as DEMO_USERS } from "@sal-ishi/practice/users";
import { contract } from "../../../packages/engine/test/step.contract";
import type { Action, Intake, World } from "@sal-ishi/engine/types";
import { check, external, sign } from "../src/auth";
import { server } from "../src/http";
import { Denied, type Practice, seedUsers, Service, today } from "../src/service";

const URL_ = process.env.TEST_DATABASE_URL ?? "postgres://sal:sal@localhost:5432/sal_test";
const db = new pg.Pool({ connectionString: URL_, max: 8 });
const wipe = () => db.query("drop schema public cascade; create schema public");
const U = Object.fromEntries(DEMO_USERS.map((u) => [u.id, u])) as Record<string, User>;
const demo: Practice = { world: () => create(), users: DEMO_USERS };
let s: Service;
let srv: Server;
let base = "";
beforeAll(async () => {
  await wipe();
  s = new Service(db, { demo, secret: "k" });
  await s.start();
  await seedUsers(db, DEMO_USERS);
  srv = server(s, { key: "test-key", devLogin: true }).listen(0);
  base = `http://localhost:${(srv.address() as AddressInfo).port}`;
});
afterAll(async () => { srv.close(); await db.end(); });
const rows = (nb: string): Intake[] => checkFile(s.world, sample(nb)).lines.flatMap((l) => (l.ok ? [l.ok] : []));

describe("אירועים", () => {
  it("נוכחות שהמפעיל שולח מגיעה למלווה, גם בעותק אחר של השרת", async () => {
    const two = new Service(db, { demo, secret: "k" });
    await two.start();
    const g = gaps(two.world, 0, 1).find((x) => x.s.nb === "pz")!;
    await s.act({ id: "v", name: "מפעיל", role: "provider", prov: g.s.provider }, { t: "roll", svc: g.s.id, came: [] });
    await two.sync();
    const w = two.view(U.ronit!);
    const xs = w.people.filter((x) => x.hospital === undefined).flatMap((x) => x.enr.filter((e) => e.svc === g.s.id && e.status === "active"));
    expect(xs.length).toBeGreaterThan(0);
    expect(xs.every((e) => recorded(e, 0))).toBe(true);
  });
  it("אותו מזהה פעמיים נרשם פעם אחת", async () => {
    const id = randomUUID();
    const a = await s.act(U.haim!, { t: "callback", pid: "pz-000" }, id);
    expect(await s.act(U.haim!, { t: "callback", pid: "pz-000" }, id)).toBe(a);
    await expect(s.act(U.ronit!, { t: "view", pid: "pz-000" }, id)).rejects.toThrow(Denied);
  });
  it("אירוע לא ניתן לשינוי או למחיקה", async () => {
    await expect(db.query("update events set actor = 'x'")).rejects.toThrow("append-only");
    await expect(db.query("delete from events")).rejects.toThrow("append-only");
  });
  it("שני שרתים כותבים במקביל, ושניהם מגיעים לאותה תמונה", async () => {
    const two = new Service(db, { demo, secret: "k" });
    await two.start();
    const ids = s.world.people.filter((p) => compNow(s.world, p) === "pz-c0").slice(5, 25).map((p) => p.id);
    await Promise.all(ids.map((pid, i) => (i % 2 ? s : two).act(U.ronit!, { t: "noanswer", pid })));
    await Promise.all([s.sync(), two.sync()]);
    expect(two.seq).toBe(s.seq);
    expect(JSON.stringify(two.world)).toBe(JSON.stringify(s.world));
  });
  it("בנייה מחדש מכל האירועים נותנת אותה תמונה", async () => {
    const x = JSON.stringify(s.world);
    await s.load("events");
    expect(JSON.stringify(s.world)).toBe(x);
  });
});

describe("פרטי זיהוי", () => {
  it("שם וטלפון לא נכנסים לאירועים, ומחיקה מנתקת אותם מהתיק", async () => {
    const xs = rows("pz");
    await s.act(U["ops-pz"]!, { t: "import", nb: "pz", file: "x", rows: xs, bad: 0 });
    const p = () => s.world.people.find((q) => q.ext === xs[0]!.ext)!;
    expect(p().first).toBe(xs[0]!.first);
    const raw = JSON.stringify((await db.query("select action from events where action->>'t' = 'import'")).rows);
    expect(raw).not.toContain(xs[0]!.phone);
    expect(raw).not.toContain(xs[0]!.last);
    await s.forget(xs[0]!.ext);
    expect(p().first).toBe("");
    expect(s.world.people.find((q) => q.ext === xs[1]!.ext)!.first).toBe(xs[1]!.first);
  });
});

describe("הרשאות", () => {
  const w: World = create();
  const other = w.people.find((p) => p.comp === "pz-c1")!;
  const mine = w.people.find((p) => p.comp === "pz-c0" && p.id !== "pz-000")!;
  const far = w.people.find((p) => p.nb === "tm" && p.comp)!;
  const svc = (nb: string, prov?: string) => w.services.find((x) => x.nb === nb && x.hour && (!prov || x.provider === prov))!.id;
  const no: [string, Action, string][] = [
    ["haim", { t: "callback", pid: other.id }, "תיק של אדם אחר"],
    ["haim", { t: "enroll", pid: "pz-000", svc: svc("pz"), role: "companion" }, "התחזות לתפקיד אחר"],
    ["haim", { t: "enroll", pid: "pz-000", svc: svc("tm"), role: "citizen" }, "שירות בשכונה אחרת"],
    ["haim", { t: "leave", pid: "pz-000", eid: other.enr[0]?.id ?? "e1", role: "citizen" }, "הרשמה של אדם אחר"],
    ["haim", { t: "measure", pid: "pz-000", a: [3, 3, 3, 3, 3] }, "מדידה עצמית"],
    ["ronit", { t: "view", pid: other.id }, "תיק של מלווה אחרת"],
    ["ronit", { t: "talk", pid: mine.id, note: "", barriers: [], fixes: [{ k: "add", svc: svc("tm") }], consent: "voice" }, "שירות משכונה אחרת"],
    ["ronit", { t: "assign", moves: [[other.id, "pz-c0"]] }, "לקחת אנשים"],
    ["ronit", { t: "pay", month: -21, prov: "x", sum: 1 }, "תשלום"],
    ["studio", { t: "roll", svc: svc("pz", "עמותת שכנים"), came: [] }, "קבוצה של מפעיל אחר"],
    ["studio", { t: "roll", svc: svc("pz", "סטודיו תנועה"), came: [], day: -9 }, "דיווח על עבר רחוק"],
    ["studio", { t: "view", pid: mine.id }, "פתיחת תיק"],
    ["ops-pz", { t: "assign", moves: [[mine.id, "pz-c1"], [far.id, "tm-c0"]] }, "שכונה שלא באחריותו"],
    ["ops-pz", { t: "pay", month: -51, prov: "עמותת שכנים", sum: 1 }, "אישור תשלום"],
    ["ops-pz", { t: "nbcheck", nb: "pz", k: "privacy", on: true }, "אישור פרטיות"],
    ["ops", { t: "talk", pid: mine.id, note: "", barriers: [], fixes: [], consent: "voice" }, "שיחה במקום מלווה"],
    ["state", { t: "view", pid: mine.id }, "פתיחת תיק מהמטה"],
    ["state", { t: "callback", pid: mine.id }, "פעולה בשם אזרח"],
    ["ops", { t: "tick", days: 1 }, "קידום השעון דרך ההרשאות"],
  ];
  it.each(no)("%s לא יכול: %j (%s)", (u, a) => expect(may(w, U[u]!, a)).toBe(false));
  it("מה שכל תפקיד צריך, עובד", () => {
    expect(may(w, U.haim!, { t: "callback", pid: "pz-000" })).toBe(true);
    expect(may(w, U.ronit!, { t: "noanswer", pid: mine.id })).toBe(true);
    expect(may(w, U.studio!, { t: "roll", svc: w.services.find((x) => x.nb !== "pz" && x.hour && x.provider === "סטודיו תנועה")!.id, came: [], day: -1 })).toBe(true);
    expect(may(w, U["ops-pz"]!, { t: "assign", moves: [[mine.id, "pz-c1"]] })).toBe(true);
    expect(may(w, U.state!, { t: "decide", key: "x", choice: "later" })).toBe(true);
  });
  it("מה שיוצא מהשרת: רק מה ששייך לתפקיד", () => {
    const c = view(w, U.ronit!);
    expect(c.people.every((p) => p.comp === "pz-c0")).toBe(true);
    const p = view(w, U.studio!);
    expect(p.people.length).toBeGreaterThan(50);
    expect(p.people.every((x) => !x.age && !x.goals.length && !x.barriers.length && !x.meas.length && x.hospital === undefined && !x.phone)).toBe(true);
    const h = view(w, U.haim!);
    expect(h.people.map((x) => x.id)).toEqual(["pz-000"]);
    const o = view(w, U["ops-pz"]!);
    expect(new Set(o.people.map((x) => x.nb))).toEqual(new Set(["pz"]));
    expect(o.ops.pay).toEqual({});
    const st = view(w, U.state!);
    expect(st.people).toEqual([]);
    const t = JSON.stringify(st);
    for (const x of w.people.slice(0, 200)) expect(t).not.toContain(`${x.first} ${x.last}׳`);
  });
  it("המטה רואה את אותם מספרים בלי לקבל תיקים", () => {
    const st = view(w, U.state!);
    expect(byNb(st).map((b) => b.util)).toEqual(byNb(w).map((b) => b.util));
    expect(needs(st).length).toBe(needs(w).length);
    expect(works(st, "fall").find((x) => x.t.key === "gym")!.rate).toBe(works(w, "fall").find((x) => x.t.key === "gym")!.rate);
  });
});

describe("רשת", () => {
  const login = async (user: string) => (await fetch(`${base}/api/login`, { method: "POST", body: JSON.stringify({ user }) })).headers.get("set-cookie")!.split(";")[0]!;
  const post = (cookie: string, a: unknown, h: Record<string, string> = {}) => fetch(`${base}/api/actions`, { method: "POST", headers: { cookie, ...h }, body: typeof a === "string" ? a : JSON.stringify({ a }) });
  it("בלי כניסה אין כלום, ועם כניסה רק מה שמותר", async () => {
    expect((await fetch(`${base}/api/world`)).status).toBe(401);
    expect((await fetch(`${base}/api/world`, { headers: { cookie: "sal=abc.def" } })).status).toBe(401);
    const c = await login("haim");
    const w = (await (await fetch(`${base}/api/world`, { headers: { cookie: c } })).json()) as { world: World };
    expect(w.world.people.length).toBe(1);
    expect((await post(c, { t: "callback", pid: "pz-000" })).status).toBe(200);
    expect((await post(c, { t: "callback", pid: "pz-001" })).status).toBe(403);
    expect((await db.query("select count(*) n from reads where actor = 'haim'")).rows[0].n).toBeGreaterThan(0);
  });
  it("אתר זר, גוף פגום וגוף ענק נדחים", async () => {
    const c = await login("ronit");
    expect((await post(c, { t: "view", pid: "pz-000" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(c, "{")).status).toBe(400);
    expect((await post(c, { x: 1 })).status).toBe(400);
    const big = await post(c, `{"a":"${"x".repeat(2_100_000)}"}`).then((r) => r.status, () => 413);
    expect(big).toBe(413);
    expect((await fetch(`${base}/../../etc/passwd`)).status).toBe(404);
  });
  it("דוחות לפי תפקיד, ומזהה מחקר שלא מגלה את התיק", async () => {
    const get = async (u: string, r: string) => fetch(`${base}/api/reports/${r}.csv?month=-20`, { headers: { cookie: await login(u) } });
    expect((await get("ops", "payments")).status).toBe(200);
    expect((await get("ops-pz", "payments")).status).toBe(403);
    expect((await get("ops-pz", "research")).status).toBe(403);
    expect((await get("state", "attendance")).status).toBe(403);
    const t = await (await get("ops", "research")).text();
    expect(t).not.toContain("pz-0");
    expect(await (await get("ops-pz", "attendance")).text()).not.toContain("רוממה");
  });
  it("שינוי מגיע לחלון פתוח תוך פחות משתי שניות", async () => {
    const r = await fetch(`${base}/api/stream`, { headers: { cookie: await login("ronit") } });
    const rd = r.body!.getReader();
    await rd.read();
    const t = Date.now();
    void post(await login("haim"), { t: "callback", pid: "pz-000" });
    await rd.read();
    expect(Date.now() - t).toBeLessThan(2000);
    await rd.cancel();
  });
});

describe("הזדהות", () => {
  it("עוגייה: חתימה, תוקף ושינוי", () => {
    const t = sign("k", "a", 10, 0);
    expect(check("k", t, 5000)).toBe("a");
    expect(check("k", t, 11_000)).toBeNull();
    expect(check("z", t, 5000)).toBeNull();
    expect(check("k", `${Buffer.from('{"sub":"b","exp":9999999999}').toString("base64url")}.${t.split(".")[1]}`)).toBeNull();
  });
  it("אסימון ארגוני: רק חתימה, מנפיק וקהל נכונים", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const o = { issuer: "https://id", audience: "sal", keys: async () => [{ ...publicKey.export({ format: "jwk" }), kid: "1" }] };
    const mk = (c: object, h: object = { alg: "RS256", kid: "1" }) => { const x = [h, { iss: "https://id", aud: "sal", exp: 9e9, sub: "ronit", ...c }].map((y) => Buffer.from(JSON.stringify(y)).toString("base64url")).join("."); return `${x}.${createSign("RSA-SHA256").update(x).sign(privateKey, "base64url")}`; };
    expect(await external(o, mk({}))).toBe("ronit");
    for (const bad of [mk({ aud: "x" }), mk({ iss: "x" }), mk({ exp: 1 }), mk({}, { alg: "none", kid: "1" }), mk({}, { alg: "RS256", kid: "2" }), `${mk({}).slice(0, -6)}AAAAAA`]) expect(await external(o, bad)).toBeNull();
  });
});

describe("יום ראשון בייצור", () => {
  it("ממערכת ריקה ועד שכונה פתוחה, והשעון מתקדם פעם אחת ביום בלי להמציא נתונים", async () => {
    await wipe();
    const p = new Service(db, { secret: "k" });
    await p.start();
    expect(p.world.day).toBe(today());
    expect(p.world.people.length).toBe(0);
    const hq = U.ops!;
    const go = (a: Action) => p.act(hq, a);
    await go({ t: "nbadd", name: "שכונה א", n: 60, opens: p.world.day + 30, lang: "עברית" });
    const nb = p.world.nbs[0]!.id;
    await go({ t: "prov", name: "מפעיל א" });
    for (const doc of ["agreement", "insurance", "staff", "access", "training"] as const) await go({ t: "provdoc", id: p.world.ops.prov[0]!.id, doc, until: p.world.day + 365 });
    const kinds = ["club", "games", "choir", "gym", "chair", "walk", "talkgrp", "give", "talk", "phone1", "phoneg", "support", "bars", "aids", "watch"];
    for (const [i, t] of kinds.entries()) await go({ t: "svcadd", nb, tpl: t, provider: "מפעיל א", days: [i % 5], hour: `${9 + (i % 6)}:00`.padStart(5, "0"), place: "מרכז", walk: 5, cap: 20, start: 0 });
    await go({ t: "compadd", nb, name: "מלווה א" });
    const xs = checkFile(p.world, sample("x", 40)).lines.flatMap((l) => (l.ok ? [l.ok] : []));
    await go({ t: "import", nb, file: "f", rows: xs, bad: 4 });
    await go({ t: "assign", moves: spread(p.world, unassigned(p.world)) });
    await go({ t: "nbopen", nb });
    expect(p.world.nbs[0]!.setup).toBeDefined();
    for (const k of ["deal", "privacy", "train", "drill"]) await go({ t: "nbcheck", nb, k, on: true });
    await go({ t: "nbopen", nb });
    expect(p.world.nbs[0]!.setup).toBeUndefined();
    const me: User = { id: "c", name: "מלווה א", role: "companion", comp: p.world.comps[0]!.id };
    const who = p.world.people[0]!;
    await p.act(me, { t: "welcome", pid: who.id, goals: ["people"], barriers: [], a: [1, 1, 1, 1, 1, 1], channel: "phone" });
    const club = p.world.services.find((x) => x.tpl === "club")!;
    await p.act(me, { t: "enroll", pid: who.id, svc: club.id, role: "companion" });
    const next = new Date(Date.now() + 7 * 864e5);
    const two = new Service(db, { secret: "k" });
    await two.start();
    await Promise.all([p.clock(next), two.clock(next)]);
    await Promise.all([p.sync(), two.sync()]);
    expect(p.world.day).toBe(today(next));
    expect(two.world.day).toBe(p.world.day);
    expect(p.world.people.every((x) => x.enr.every((e) => !e.att.length))).toBe(true);
    const g = gaps(p.world)[0]!;
    expect(g.s.id).toBe(club.id);
    await p.act({ id: "v", name: "מפעיל א", role: "ops" }, { t: "roll", svc: club.id, day: g.day, came: p.world.people.flatMap((x) => x.enr.map((e) => e.id)) });
    expect(gaps(p.world).length).toBe(0);
    await expect(p.act(hq, { t: "tick", days: 1 })).rejects.toThrow(Denied);
  });
});

describe("טקסט חופשי, הודעות והרשאות", () => {
  let x: Service;
  beforeAll(async () => {
    await wipe();
    x = new Service(db, { demo, secret: "k", notes: "new-key,old-key" });
    await x.start();
    await seedUsers(db, DEMO_USERS);
  });
  it("מה שנאמר בשיחה לא קריא במסד, וחוזר שלם אחרי טעינה מחדש ואחרי החלפת מפתח", async () => {
    await x.act(U.ronit!, { t: "talk", pid: "pz-000", note: "פחדתי ליפול במדרגות", barriers: ["fall"], fixes: [], consent: "voice" });
    await x.act(U.ronit!, { t: "stage", pid: "pz-000", n: 2, note: "מתקשה מאז הנפילה" });
    await x.act(U.ronit!, { t: "track", pid: "pz-000", k: "full", why: "עבר ניתוח" });
    const raw = JSON.stringify((await db.query("select action from events")).rows);
    for (const t of ["פחדתי", "מתקשה מאז", "עבר ניתוח"]) expect(raw).not.toContain(t);
    expect(raw).toContain("enc:");
    const y = new Service(db, { demo, secret: "k", notes: "newer,new-key" });
    await y.load("events");
    expect(y.print()).toBe(x.print());
    expect(JSON.stringify(y.world.log)).toContain("פחדתי");
    const z = new Service(db, { demo, secret: "k", notes: "other" });
    await expect(z.load("events")).rejects.toThrow("אין מפתח");
  });
  it("תמונת המצב השמורה מוצפנת ונותנת אותו עולם", async () => {
    for (let i = x.seq; i < 500; i++) await x.act(U.ronit!, { t: "noanswer", pid: "pz-000" });
    const s0 = (await db.query("select world from snapshots")).rows;
    expect(s0.length).toBe(1);
    expect(Object.keys(s0[0].world)).toEqual(["sealed"]);
    const y = new Service(db, { demo, secret: "k", notes: "new-key" });
    await y.load();
    expect(y.print()).toBe(x.print());
  }, 60_000);
  it("הודעה נכתבת עם הפעולה, נשלחת פעם אחת, וכישלון חוזר לתור ואז מסומן", async () => {
    const g = x.world.services.find((s) => s.nb === "pz" && !s.status && !x.world.people.find((p) => p.id === "pz-000")!.enr.some((e) => e.svc === s.id))!;
    await x.act(U.ronit!, { t: "propose", pid: "pz-000", svc: g.id });
    const m = (await db.query("select text, target from messages")).rows;
    expect(m.length).toBe(1);
    expect(m[0].text).not.toContain("חיים");
    let down = true;
    const got: string[] = [];
    const send = async (q: { to: string }) => { if (down) throw new Error("down"); got.push(q.to); };
    await x.pump(send);
    expect((await x.health()).messages.waiting).toBe(1);
    await db.query("update messages set next_at = now()");
    down = false;
    await Promise.all([x.pump(send), x.pump(send)]);
    expect(got).toEqual(["pz-000"]);
    await x.act(U.ops!, { t: "nag", key: "k", who: "סטודיו תנועה", text: "חסר דיווח" });
    down = true;
    for (let i = 0; i < 5; i++) { await db.query("update messages set next_at = now() where status = 'new'"); await x.pump(send); }
    expect((await x.health()).messages).toMatchObject({ waiting: 0, failed: 1 });
  });
  it("רק מנהל משתמשים משנה הרשאות, לא לעצמו, והשינוי נרשם", async () => {
    const n = { id: "dana", name: "דנה", role: "companion", scope: { comp: "pz-c1", hq: false, evil: 1 }, active: true };
    await expect(x.setUser(U["ops-pz"]!, n)).rejects.toThrow(Denied);
    await expect(x.setUser(U.ops!, { ...n, id: "ops" })).rejects.toThrow(Denied);
    await expect(x.setUser(U.ops!, { ...n, scope: {} })).rejects.toThrow("scope");
    await x.setUser(U.ops!, n);
    const d = (await x.user("dana"))!;
    expect(d.comp).toBe("pz-c1");
    expect(d).not.toHaveProperty("evil");
    await x.setUser(U.ops!, { ...n, active: false });
    expect(await x.user("dana")).toBeNull();
    expect((await db.query("select * from user_log")).rows.length).toBe(2);
    await expect(db.query("delete from user_log")).rejects.toThrow("append-only");
  });
  it("בקרה כספית רואה סכומים בלי שמות, והגורם המקצועי רואה רק בקשות ארציות", async () => {
    const f = x.view(U.fin!);
    expect(f.people.length).toBeGreaterThan(100);
    expect(f.people.every((p) => !p.first && !p.barriers.length && !p.goals.length && !p.meas.length)).toBe(true);
    expect(f.log.length).toBe(0);
    const m = monthStart(monthStart(x.world.day) - 1);
    expect(payments(f, m).map((r) => [r.prov, r.sum])).toEqual(payments(x.world, m).map((r) => [r.prov, r.sum]));
    const q = x.view(U.prof!);
    expect(q.people.length).toBeLessThan(5);
    expect(q.ops.req!.every((r) => r.at === "hq")).toBe(true);
    for (const a of [{ t: "nag", key: "k", who: "x", text: "x" }, { t: "prov", name: "x" }, { t: "import", nb: "pz", file: "f", rows: [], bad: 0 }] as Action[]) for (const u of [U.fin!, U.prof!]) expect(may(x.world, u, a)).toBe(false);
    expect(x.report(U.fin!, "payments", m)).toContain("סטודיו תנועה");
    expect(x.report(U.fin!, "attendance", m)).toBeNull();
    const pv = x.view(U.studio!);
    expect(JSON.stringify(pv)).not.toContain('"disc"');
  });
});

describe("רענון מסכים", () => {
  it("שינוי מודיע רק למי שהוא נוגע אליו", () => {
    const w = create();
    const p = w.people.find((x) => x.comp === "pz-c1")!;
    const far = w.people.find((x) => x.nb === "tm" && x.comp)!;
    const a: Action = { t: "noanswer", pid: p.id };
    expect([U.haim!, U.ronit!, U["ops-pz"]!, U.ops!, U.state!].map((u) => touches(w, u, a))).toEqual([false, true, true, true, true]);
    expect(touches(w, U.ronit!, { t: "noanswer", pid: far.id })).toBe(false);
    expect(touches(w, U["ops-pz"]!, { t: "noanswer", pid: far.id })).toBe(false);
    expect(touches(w, U.haim!, { t: "tick", days: 1 })).toBe(true);
  });
});

describe("כניסה מול ספק הזדהות", () => {
  it("קוד עם PKCE, אסימון חתום, והרשאה רק למי שברשימה", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    let sub = "ronit";
    let seen = { nonce: "", challenge: "" };
    const idp = http.createServer((q, r) => {
      let b = "";
      q.on("data", (c) => (b += c)).on("end", () => {
        const f = new URLSearchParams(b);
        const ok = f.get("code") === "good" && createHash("sha256").update(f.get("code_verifier") ?? "").digest("base64url") === seen.challenge;
        const t = [{ alg: "RS256", kid: "1" }, { iss: "https://id", aud: "sal", exp: 9e9, sub, nonce: seen.nonce }].map((y) => Buffer.from(JSON.stringify(y)).toString("base64url")).join(".");
        r.writeHead(ok ? 200 : 400, { "content-type": "application/json" }).end(JSON.stringify({ id_token: `${t}.${createSign("RSA-SHA256").update(t).sign(privateKey, "base64url")}` }));
      });
    }).listen(0);
    const app = new Service(db, { demo, secret: "k", notes: "new-key" });
    await app.load();
    const web = server(app, { key: "z", devLogin: false, oidc: { issuer: "https://id", audience: "sal", keys: async () => [{ ...publicKey.export({ format: "jwk" }), kid: "1" }] }, flow: { authorize: "https://id/auth", token: `http://localhost:${(idp.address() as AddressInfo).port}/token`, client: "sal", back: "http://app/api/sso/back" } }).listen(0);
    const at = `http://localhost:${(web.address() as AddressInfo).port}`;
    const go = async (code: string, twist = "") => {
      const a = await fetch(`${at}/api/sso`, { redirect: "manual" });
      const u = new URL(a.headers.get("location")!);
      seen = { nonce: u.searchParams.get("nonce")!, challenge: u.searchParams.get("code_challenge")! };
      return fetch(`${at}/api/sso/back?code=${code}&state=${u.searchParams.get("state")}${twist}`, { redirect: "manual", headers: { cookie: a.headers.get("set-cookie")!.split(";")[0]! } });
    };
    const good = await go("good");
    expect(good.headers.get("location")).toBe("/");
    const sal = good.headers.getSetCookie().find((c) => c.startsWith("sal="))!.split(";")[0]!;
    expect((await (await fetch(`${at}/api/me`, { headers: { cookie: sal } })).json()).id).toBe("ronit");
    for (const bad of [await go("bad"), await go("good", "x")]) expect(bad.headers.get("location")).toBe("/?in=no");
    sub = "stranger";
    expect((await go("good")).headers.get("location")).toBe("/?in=no");
    expect((await fetch(`${at}/api/dev-users`)).status).toBe(401);
    web.close(); idp.close();
  });
});

describe("גיבוי ושחזור", () => {
  it("מסד ששוחזר מגיבוי נותן אותה תמונת מצב, ושומר על האיסור לשנות אירועים", async () => {
    const a = new Service(db, { demo, secret: "k", notes: "new-key" });
    await a.load("events");
    const u = new URL(URL_);
    const to = `${u.pathname.slice(1)}_restored`;
    const env = { ...process.env, DATABASE_URL: URL_, BACKUP_KEY: "test", RESTORE_URL: URL_.replace(u.pathname, `/${to}`), BACKUP_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "sal-")) };
    const dir = path.join(import.meta.dirname, "../ops");
    const file = execFileSync("bash", [path.join(dir, "backup.sh")], { env }).toString().trim().split("\n").pop()!;
    expect(fs.readFileSync(file).subarray(0, 5).toString()).not.toBe("PGDMP");
    await db.query(`drop database if exists ${to}`);
    await db.query(`create database ${to}`);
    execFileSync("bash", [path.join(dir, "restore.sh"), file], { env });
    const db2 = new pg.Pool({ connectionString: env.RESTORE_URL });
    const b = new Service(db2, { demo, secret: "k", notes: "new-key" });
    await b.load("events");
    expect(b.seq).toBe(a.seq);
    expect(b.print()).toBe(a.print());
    await expect(db2.query("delete from events")).rejects.toThrow("append-only");
    await db2.end();
    await db.query(`drop database ${to}`);
  }, 60_000);
});

describe("שלב אחד לכל פעולה: השרת מול המסד", () => contract(async () => {
  await wipe();
  const x = new Service(db, { demo, secret: "k" });
  await x.start();
  const events = async () => (await db.query("select id, actor, role, day, engine, rules_version, action from events order by seq")).rows.map(({ rules_version, action, ...r }) => ({ ...r, rules: rules_version, action: x.crypt.openAction(action) }));
  return {
    act: async (u, a, id) => { try { await x.act(u, a, id); return { ok: true, event: (await events()).find((e) => e.id === id)! }; } catch (e) { if (e instanceof Denied) return { ok: false, why: e.why }; throw e; } },
    world: () => x.world, events, rebuild: () => x.load("events"),
  };
}));

describe("דחיסה", () => {
  const get = (url: string, how: string) => new Promise<{ how?: string; n: number; body: Buffer }>((ok, no) => http.get(url, { headers: { "accept-encoding": how, cookie: `sal=${sign("z", "ops")}` } }, (r) => { const xs: Buffer[] = []; r.on("data", (c: Buffer) => xs.push(c)); r.on("end", () => { const body = Buffer.concat(xs); ok({ how: r.headers["content-encoding"], n: body.length, body }); }); }).on("error", no));
  it("קובצי המסכים ותשובות השרת קטנים לפחות פי ארבעה, והתוכן זהה", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "web-"));
    fs.mkdirSync(path.join(dir, "assets"));
    const text = Array.from({ length: 4000 }, (_, i) => `export const a${i} = "ערך מספר ${i}";`).join("\n");
    fs.writeFileSync(path.join(dir, "assets/a.js"), text);
    await wipe();
    const x = new Service(db, { demo, secret: "k" });
    await x.start();
    await seedUsers(db, DEMO_USERS);
    const web = server(x, { key: "z", devLogin: true, web: dir }).listen(0);
    const at = `http://localhost:${(web.address() as AddressInfo).port}`;
    for (const u of ["/assets/a.js", "/api/world"]) {
      const raw = await get(at + u, "identity");
      expect(raw.how).toBeUndefined();
      for (const how of ["br", "gzip"]) {
        const z = await get(at + u, how);
        expect(z.how).toBe(how);
        expect(z.n * 4).toBeLessThan(raw.n);
        expect((how === "br" ? zlib.brotliDecompressSync(z.body) : zlib.gunzipSync(z.body)).equals(raw.body)).toBe(true);
      }
    }
    web.close();
  });
});
