// נבנה לתוך dist/sal, לצד הכלים הקיימים. mode=single: קובץ HTML אחד בלי תלות ברשת.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";
import path from "path";
import { create } from "../../packages/engine/src/sim";

// ערכי מדיניות שעוד לא הוכרעו מגיעים מקובץ חיצוני (POLICY_FILE), ולא נשמרים כאן. בלעדיו הכללים האלה כבויים.
const policy = process.env.POLICY_FILE ? (JSON.parse(fs.readFileSync(process.env.POLICY_FILE, "utf8")) as Parameters<typeof create>[0]) : undefined;

// יום הפתיחה מחושב פעם אחת בבנייה, כדי שהמסך הראשון ייטען מיד גם בטלפון.
const day0 = () => ({
  name: "day0",
  resolveId: (id: string) => (id === "virtual:day0" ? "\0day0" : undefined),
  load: (id: string) => (id === "\0day0" ? `export default ${process.env.VITE_API === "1" ? '""' : JSON.stringify(JSON.stringify(create(policy)))}` : undefined),
});

// תוצאות מדידה מוצגות רק בבנייה שמקבלת קובץ חיצוני (EVIDENCE_FILE). הקובץ לא נשמר כאן,
// ובלעדיו המסלול המודרך פשוט לא מציג את החלק הזה.
const evidence = () => ({
  name: "evidence",
  resolveId: (id: string) => (id === "virtual:evidence" ? "\0evidence" : undefined),
  load: (id: string) => (id === "\0evidence" ? `export default ${process.env.EVIDENCE_FILE ? fs.readFileSync(process.env.EVIDENCE_FILE, "utf8") : "null"}` : undefined),
});

export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), day0(), evidence(), ...(single ? [viteSingleFile()] : [])],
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
