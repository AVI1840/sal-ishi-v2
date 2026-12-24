// גרסת הדפדפן נבנית אל dist/sal. mode=single: קובץ HTML אחד בלי תלות ברשת.
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "path";
import { createHash } from "node:crypto";

/** קובץ sw.js עם רשימת כל קובצי הבנייה. נשמרים רק המסכים, אף פעם לא תשובות מהשרת */
const offline = (): Plugin => ({
  name: "sal-offline",
  apply: "build",
  generateBundle(_, bundle) {
    const files = ["./", ...Object.keys(bundle).map((f) => `./${f}`)].sort();
    const version = createHash("sha256").update(files.join()).digest("hex").slice(0, 12);
    this.emitFile({
      type: "asset",
      fileName: "sw.js",
      source: `const V = "sal-field-${version}", FILES = ${JSON.stringify(files)};
addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sal-field-") && k !== V).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/api/")) return;
  // הדף עצמו: מהרשת, ואם היא לא עונה תוך שלוש שניות, מהמכשיר. דפים אחרים באותו אתר לא נוגעים בהם
  if (e.request.mode === "navigate" && u.pathname !== new URL("./", location).pathname && u.pathname !== new URL("./index.html", location).pathname) return;
  if (e.request.mode === "navigate") return e.respondWith(fetch(e.request, { signal: AbortSignal.timeout(3000) }).catch(() => caches.match("./")));
  e.respondWith(caches.match(e.request).then((x) => x || fetch(e.request)));
});
`,
    });
  },
});

export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), ...(single ? [viteSingleFile()] : [offline()])],
    css: { postcss: { plugins: [] } },
    server: { port: 5177 },
    build: {
      outDir: path.resolve(__dirname, single ? "../../dist/sal-single" : "../../dist/sal"),
      emptyOutDir: true,
      assetsInlineLimit: single ? 1e8 : 4096,
      chunkSizeWarningLimit: 5000,
    },
  };
});
