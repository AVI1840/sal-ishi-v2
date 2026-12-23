// גרסת הדפדפן נבנית אל dist/sal. mode=single: קובץ HTML אחד בלי תלות ברשת.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "path";

export default defineConfig(({ mode }) => {
  const single = mode === "single";
  return {
    base: "./",
    plugins: [react(), ...(single ? [viteSingleFile()] : [])],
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
