// נבנה לתוך dist/sal, לצד הכלים הקיימים. mode=single: קובץ HTML אחד בלי תלות ברשת.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";
import path from "path";
import { load } from "../../packages/practice/build.mjs";

// ערכי מדיניות שעוד לא הוכרעו מגיעים מקובץ חיצוני (POLICY_FILE), ולא נשמרים כאן. בלעדיו הכללים האלה כבויים.
const policy = process.env.POLICY_FILE ? JSON.parse(fs.readFileSync(process.env.POLICY_FILE, "utf8")) : undefined;

/** נתוני התרגול מחושבים פעם אחת בבנייה ונכנסים כקובץ נפרד. בבנייה שמול השרת הקובץ ריק */
const practice = () => ({
  name: "practice",
  resolveId: (id: string) => (id === "virtual:practice" ? "\0practice" : undefined),
  load: async (id: string) => {
    if (id !== "\0practice") return undefined;
    if (process.env.VITE_API === "1") return "export default null";
    const p = (await load("practice")).practice(policy);
    return `export default ${JSON.stringify({ world: JSON.stringify(p.world()), users: p.users })}`;
  },
});

export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), practice(), ...(single ? [viteSingleFile()] : [])],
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
