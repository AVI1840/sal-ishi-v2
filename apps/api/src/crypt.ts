// הצפנת טקסט חופשי לפני שהוא נשמר. AES-256-GCM. המפתח הראשון כותב, כולם קוראים, וכך אפשר להחליף מפתח בלי להשבית.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { Action } from "../../live/src/engine/types";

const FREE = ["note", "why"] as const;
export class Crypt {
  private keys: { id: string; key: Buffer }[];
  constructor(list: string) {
    this.keys = list.split(",").map((k) => k.trim()).filter(Boolean).map((k) => {
      const key = createHash("sha256").update(`sal-notes:${k}`).digest();
      return { id: createHash("sha256").update(key).digest("hex").slice(0, 8), key };
    });
    if (!this.keys.length) throw new Error("חסר מפתח להצפנת טקסט");
  }
  seal(x: string): string {
    const k = this.keys[0]!;
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", k.key, iv);
    const body = Buffer.concat([c.update(x, "utf8"), c.final()]);
    return `enc:${k.id}:${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64")}`;
  }
  open(x: string): string {
    const [tag, id, data] = x.split(":");
    if (tag !== "enc" || !id || !data) return x;
    const k = this.keys.find((y) => y.id === id);
    if (!k) throw new Error(`אין מפתח ${id}`);
    const b = Buffer.from(data, "base64");
    const d = createDecipheriv("aes-256-gcm", k.key, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  }
  private each(a: Action, f: (x: string) => string): Action {
    const o = { ...a } as Record<string, unknown>;
    for (const k of FREE) if (typeof o[k] === "string" && o[k]) o[k] = f(o[k] as string);
    return o as unknown as Action;
  }
  sealAction = (a: Action) => this.each(a, (x) => this.seal(x));
  openAction = (a: Action) => this.each(a, (x) => this.open(x));
}
