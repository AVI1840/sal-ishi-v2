// נבנה לתוך dist/live, לצד הכלים הקיימים. mode=single: קובץ HTML אחד בלי תלות ברשת.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "path";
import { create } from "./src/engine/sim";

// יום הפתיחה מחושב פעם אחת בבנייה, כדי שהמסך הראשון ייטען מיד גם בטלפון.
const day0 = () => ({
  name: "day0",
  resolveId: (id: string) => (id === "virtual:day0" ? "\0day0" : undefined),
  load: (id: string) => (id === "\0day0" ? `export default ${JSON.stringify(JSON.stringify(create()))}` : undefined),
});

export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), day0(), ...(single ? [viteSingleFile()] : [])],
    css: { postcss: { plugins: [] } },
    server: { port: 5176 },
    build: {
      outDir: path.resolve(__dirname, single ? "../../dist/live-single" : "../../dist/live"),
      emptyOutDir: true,
      assetsInlineLimit: single ? 1e8 : 4096,
      chunkSizeWarningLimit: 5000,
    },
  };
});
