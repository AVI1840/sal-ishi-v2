// טוען את נתוני התרגול בזמן בנייה. ככה הקוד של הסימולציה לא נכנס למסכים, רק התוצאה.
import { build } from "esbuild";
import path from "node:path";

export async function load(name) {
  const r = await build({ entryPoints: [path.join(import.meta.dirname, "src", `${name}.ts`)], bundle: true, write: false, format: "esm", platform: "node", logLevel: "error" });
  return import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString("base64")}`);
}
