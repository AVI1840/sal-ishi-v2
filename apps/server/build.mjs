// בניית השרת. נתוני התרגול יוצאים לקובץ נפרד, שנטען רק כשמבקשים אותם.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
export const bundle = (outdir) =>
  build({
    absWorkingDir: here, entryPoints: { server: "src/main.ts" }, outdir, outExtension: { ".js": ".mjs" }, chunkNames: "[name]-[hash]",
    bundle: true, splitting: true, platform: "node", format: "esm", external: ["pg"], loader: { ".sql": "text" }, charset: "utf8", logLevel: "warning",
  });

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = path.join(here, "../../dist/server");
  (await import("node:fs")).rmSync(out, { recursive: true, force: true });
  await bundle(out);
}
