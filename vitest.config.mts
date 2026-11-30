import { defineConfig } from "vitest/config";

// ユニットテスト（lib/ の純粋関数）用の設定。
// E2E は Playwright（e2e/）で別に動かすので、ここでは tests/ だけを対象にする。
export default defineConfig({
  resolve: {
    // tsconfig.json の "@/*" エイリアスをテストでも使えるようにする
    tsconfigPaths: true,
    alias: {
      // "server-only" は Next.js の外で import すると例外を投げるので、テストでは空のモジュールに差し替える
      "server-only": new URL("./tests/helpers/server-only-stub.ts", import.meta.url).pathname,
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
  },
});
