import { defineConfig } from "vitest/config";
// קובצי SQL נטענים כטקסט, כמו בבנייה
export default defineConfig({
  plugins: [{ name: "sql", transform: (code, id) => (id.endsWith(".sql") ? { code: `export default ${JSON.stringify(code)}`, map: null } : undefined) }],
  test: { fileParallelism: false, testTimeout: 30_000, hookTimeout: 40_000 },
});
