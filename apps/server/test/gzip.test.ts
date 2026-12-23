import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { server } from "../src/http";
import type { Service } from "../src/service";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sal-web-"));
const js = `export const x = ${JSON.stringify("שלום ".repeat(2000))};`;
const big = { ok: true, rows: Array.from({ length: 500 }, (_, i) => ({ i, name: "שורה" })) };
let srv: http.Server;
let port = 0;
beforeAll(() => {
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "assets", "a.js"), js);
  fs.writeFileSync(path.join(dir, "assets", "p.webp"), Buffer.alloc(5000, 1));
  srv = server({ health: async () => big } as unknown as Service, { key: "k", web: dir, devLogin: false }).listen(0);
  port = (srv.address() as AddressInfo).port;
});
afterAll(() => { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const get = (p: string, gzip: boolean) => new Promise<{ enc?: string; body: Buffer }>((ok, no) => {
  http.get({ port, path: p, headers: gzip ? { "accept-encoding": "gzip, br" } : {} }, (r) => {
    const xs: Buffer[] = [];
    r.on("data", (c: Buffer) => xs.push(c));
    r.on("end", () => ok({ enc: r.headers["content-encoding"], body: Buffer.concat(xs) }));
  }).on("error", no);
});

describe("דחיסה", () => {
  it("קובץ מסכים ותשובת שרת נשלחים דחוסים, והתוכן זהה", async () => {
    for (const [p, want] of [["/assets/a.js", js], ["/healthz", JSON.stringify(big)]] as const) {
      const r = await get(p, true);
      expect(r.enc, p).toBe("gzip");
      expect(r.body.length).toBeLessThan(Buffer.byteLength(want) / 3);
      expect(gunzipSync(r.body).toString()).toBe(want);
    }
  });
  it("מי שלא ביקש דחיסה מקבל רגיל, ותמונות לא נדחסות שוב", async () => {
    expect((await get("/assets/a.js", false)).enc).toBeUndefined();
    expect((await get("/assets/p.webp", true)).enc).toBeUndefined();
  });
});
