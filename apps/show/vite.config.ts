// המסלול המודרך למצגת. אתר נפרד, בלי מעבר ממנו למסכי העבודה או אליו.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import fs from "fs";
import path from "path";
import { load } from "../../packages/practice/build.mjs";

const day0 = () => ({
  name: "day0",
  resolveId: (id: string) => (id === "virtual:day0" ? "\0day0" : undefined),
  load: async (id: string) => (id === "\0day0" ? `export default ${JSON.stringify(JSON.stringify((await load("sim")).create()))}` : undefined),
});

// תוצאות מדידה מוצגות רק בבנייה שמקבלת קובץ חיצוני (EVIDENCE_FILE). הקובץ לא נשמר כאן,
// ובלעדיו המסלול המודרך פשוט לא מציג את החלק הזה.
const evidence = () => ({
  name: "evidence",
  resolveId: (id: string) => (id === "virtual:evidence" ? "\0evidence" : undefined),
  load: (id: string) => (id === "\0evidence" ? `export default ${process.env.EVIDENCE_FILE ? fs.readFileSync(process.env.EVIDENCE_FILE, "utf8") : "null"}` : undefined),
});

export default defineConfig({
  base: "./",
  plugins: [react(), day0(), evidence()],
  css: { postcss: { plugins: [] } },
  server: { port: 5178 },
  build: { outDir: path.resolve(__dirname, "../../dist/show"), emptyOutDir: true, chunkSizeWarningLimit: 5000 },
});
