// בדיקת צורה: סוג וטווח של כל שדה. התוצאה היא עותק נקי, רק עם השדות המוכרים.
export const BAD = Symbol("bad");
export type Sch = (v: unknown) => unknown;
type Fields = Record<string, Sch>;

const MAX_DAY = 1_000_000;
export const num = (min: number, max: number): Sch => (v) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : BAD);
export const int = (min: number, max: number): Sch => (v) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? v : BAD);
/** יום במערכת: מספר שלם */
export const day = int(-MAX_DAY, MAX_DAY);
export const bool: Sch = (v) => (typeof v === "boolean" ? v : BAD);
/** טקסט. min: כמה תווים לפחות, אחרי הורדת רווחים */
export const str = (max: number, min = 0): Sch => (v) => (typeof v === "string" && v.length <= max && v.trim().length >= min ? v : BAD);
export const id = str(80, 1);
export const oneOf = (xs: readonly (string | number | null)[]): Sch => (v) => (xs.includes(v as string) ? v : BAD);
export const nullable = (s: Sch): Sch => (v) => (v === null ? null : s(v));
export const arr = (s: Sch, max: number, min = 0): Sch => (v) => {
  if (!Array.isArray(v) || v.length > max || v.length < min) return BAD;
  const out = v.map((x) => s(x));
  return out.includes(BAD) ? BAD : out;
};
export const pair = (a: Sch, b: Sch): Sch => (v) => {
  if (!Array.isArray(v) || v.length !== 2) return BAD;
  const x = a(v[0]), y = b(v[1]);
  return x === BAD || y === BAD ? BAD : [x, y];
};
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** אובייקט. שדה שמסומן opt מותר להשמיט, ושדה שלא ברשימה נזרק */
export const obj = (fields: Fields, optional: Fields = {}): Sch => (v) => {
  if (!plain(v)) return BAD;
  const out: Record<string, unknown> = {};
  for (const [k, s] of Object.entries(fields)) {
    const x = s(v[k]);
    if (x === BAD) return BAD;
    out[k] = x;
  }
  for (const [k, s] of Object.entries(optional)) {
    if (v[k] === undefined) continue;
    const x = s(v[k]);
    if (x === BAD) return BAD;
    out[k] = x;
  }
  return out;
};
/** אחת מכמה צורות, לפי שדה מבחין */
export const by = (key: string, cases: Record<string, Sch>): Sch => (v) => {
  if (!plain(v)) return BAD;
  const s = typeof v[key] === "string" && Object.hasOwn(cases, v[key]) ? cases[v[key]] : undefined;
  return s ? s(v) : BAD;
};
