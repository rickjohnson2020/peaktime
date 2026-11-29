import { defineConfig } from "vitest/config";

// ユニットテスト（lib/ の純粋関数）用の設定。
// E2E は Playwright（e2e/）で別に動かすので、ここでは tests/ だけを対象にする。
export default defineConfig({
  resolve: {
    // tsconfig.json の "@/*" エイリアスをテストでも使えるようにする
    tsconfigPaths: true,
  },
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    environment: "node",
    // Phase 0 の時点ではテスト対象のロジックがまだないため、0件でも成功扱いにする
    passWithNoTests: true,
  },
});
