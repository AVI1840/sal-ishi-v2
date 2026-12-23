// מסלול שתי הדקות, בקישור נפרד מהמערכת. נבנה אל dist/show.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import fs from "fs";
import path from "path";

// תוצאות מדידה מוצגות רק בבנייה שמקבלת קובץ חיצוני (EVIDENCE_FILE). הקובץ לא נשמר כאן.
const evidence = () => ({
  name: "evidence",
  resolveId: (id: string) => (id === "virtual:evidence" ? "\0evidence" : undefined),
  load: (id: string) => (id === "\0evidence" ? `export default ${process.env.EVIDENCE_FILE ? fs.readFileSync(process.env.EVIDENCE_FILE, "utf8") : "null"}` : undefined),
});

export default defineConfig({
  base: "./",
  plugins: [react(), evidence()],
  css: { postcss: { plugins: [] } },
  server: { port: 5178 },
  build: { outDir: path.resolve(__dirname, "../../dist/show"), emptyOutDir: true, chunkSizeWarningLimit: 5000 },
});
