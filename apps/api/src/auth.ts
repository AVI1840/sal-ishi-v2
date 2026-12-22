// הזדהות. בייצור: אסימון של ספק ההזדהות הארגוני, נבדק מול המפתחות הציבוריים שלו. בבדיקות: כניסה מקומית.
import { createHmac, createPublicKey, timingSafeEqual, verify as rsa, type JsonWebKey } from "node:crypto";

const b64 = (x: string | Buffer) => Buffer.from(x).toString("base64url");
const mac = (key: string, x: string) => createHmac("sha256", key).update(x).digest();

/** עוגיית כניסה חתומה, לשעות עבודה של יום אחד */
export function sign(key: string, sub: string, ttl = 8 * 3600, now = Date.now()): string {
  const body = b64(JSON.stringify({ sub, exp: Math.floor(now / 1000) + ttl }));
  return `${body}.${b64(mac(key, body))}`;
}
export function check(key: string, token: string | undefined, now = Date.now()): string | null {
  const [body, sig] = (token ?? "").split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig, "base64url");
  const b = mac(key, body);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const x = JSON.parse(Buffer.from(body, "base64url").toString()) as { sub: string; exp: number };
  return x.exp > now / 1000 ? x.sub : null;
}

export interface Oidc {
  issuer: string;
  audience: string;
  keys: () => Promise<(JsonWebKey & { kid?: string })[]>;
}
/** אימות אסימון חיצוני: חתימה, מנפיק, קהל יעד ותוקף. רק RS256 */
export async function external(o: Oidc, token: string, now = Date.now()): Promise<string | null> {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  try {
    const head = JSON.parse(Buffer.from(h, "base64url").toString()) as { alg: string; kid?: string };
    if (head.alg !== "RS256") return null;
    const key = (await o.keys()).find((k) => k.kid === head.kid);
    if (!key || !rsa("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key, format: "jwk" }), Buffer.from(s, "base64url"))) return null;
    const c = JSON.parse(Buffer.from(p, "base64url").toString()) as { iss: string; aud: string | string[]; exp: number; nbf?: number; sub: string };
    const t = now / 1000;
    return c.iss === o.issuer && [c.aud].flat().includes(o.audience) && c.exp > t && (c.nbf ?? 0) <= t + 30 && c.sub ? c.sub : null;
  } catch {
    return null;
  }
}
export function jwks(url: string): Oidc["keys"] {
  let at = 0;
  let xs: (JsonWebKey & { kid?: string })[] = [];
  return async () => {
    if (Date.now() - at > 36e5) {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error(`jwks ${r.status}`);
      xs = ((await r.json()) as { keys: typeof xs }).keys;
      at = Date.now();
    }
    return xs;
  };
}
