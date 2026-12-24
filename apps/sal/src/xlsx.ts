// קריאת הגיליון הראשון של קובץ Excel, לטקסט מופרד בטאבים. בלי ספרייה חיצונית.
// קובץ xlsx הוא zip של קובצי XML. כאן רק קוראים אותו; הבדיקה של השורות נעשית במנוע.
const MAX = 5 * 1024 * 1024;
const NOT = "זה לא קובץ Excel (xlsx). לשמור מחדש באקסל, או להדביק את השורות";

async function unzip(buf: Uint8Array): Promise<Map<string, () => Promise<string>>> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let end = buf.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(NOT);
  const out = new Map<string, () => Promise<string>>();
  for (let at = v.getUint32(end + 16, true), k = v.getUint16(end + 10, true); k > 0; k--) {
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true);
    const local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(buf.subarray(at + 46, at + 46 + n));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = buf.slice(start, start + size);
    out.set(name, async () => (method === 0 ? new TextDecoder().decode(data) : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()));
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}

const ENT: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const text = (s: string) => s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, x: string) => (x[0] === "#" ? String.fromCodePoint(Number(x[1] === "x" ? `0x${x.slice(2)}` : x.slice(1))) : (ENT[x] ?? m)));
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
/** כל הטקסט בתוך תא או מחרוזת משותפת, גם כשהוא מחולק לקטעים בעיצוב שונה */
const runs = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => text(m[1]!)).join("");

/** אילו עיצובי תא הם תאריך, לפי מספר העיצוב */
function dates(styles: string): boolean[] {
  const custom = new Map([...styles.matchAll(/<numFmt\s[^>]*>/g)].map((m) => [attr(m[0], "numFmtId"), text(attr(m[0], "formatCode") ?? "")]));
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "";
  return [...xfs.matchAll(/<xf\s[^>]*>/g)].map((m) => {
    const id = attr(m[0], "numFmtId") ?? "0";
    return (+id >= 14 && +id <= 17) || +id === 22 || /[dy]/i.test((custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, ""));
  });
}
/** תאריך באקסל הוא מספר הימים מסוף 1899 */
const asDate = (n: number) => {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
};
const column = (ref: string) => [...ref.replace(/\d/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const cell = (s: string) => {
  const x = s.replace(/[\t\r\n]+/g, " ");
  return x.includes('"') ? `"${x.replace(/"/g, '""')}"` : x;
};

export async function readXlsx(buf: Uint8Array): Promise<string> {
  if (buf.length > MAX) throw new Error("הקובץ גדול מדי. עד 5 מגה");
  const zip = await unzip(buf);
  const get = async (name: string) => (await zip.get(name)?.()) ?? "";
  const book = await get("xl/workbook.xml");
  const first = /<sheet\s[^>]*>/.exec(book)?.[0];
  const rel = first && attr(first, "r:id");
  const target = [...(await get("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((m) => attr(m, "Id") === rel);
  const path = target && attr(target, "Target");
  if (!path) throw new Error(NOT);
  const sheet = await get(path.startsWith("/") ? path.slice(1) : `xl/${path}`);
  const shared = [...(await get("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]!));
  const isDate = dates(await get("xl/styles.xml"));
  const rows = [...sheet.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map((r) => {
    const out: string[] = [];
    let next = 0;
    for (const m of r[1]!.matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = m[1] ?? "", body = m[2] ?? "";
      const at = attr(tag, "r") ? column(attr(tag, "r")!) : next;
      next = at + 1;
      const type = attr(tag, "t");
      const v = text(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
      const value = type === "s" ? (shared[+v] ?? "") : type === "inlineStr" ? runs(body) : type === "b" ? (v === "1" ? "כן" : "לא") : v && (!type || type === "n") && isDate[+(attr(tag, "s") ?? 0)] ? asDate(+v) : v;
      while (out.length < at) out.push("");
      out[at] = cell(value);
    }
    return out.join("\t");
  });
  return rows.join("\n");
}
