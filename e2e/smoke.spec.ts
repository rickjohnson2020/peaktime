import { expect, test } from "@playwright/test";

// トップページが表示できることだけを確認する（Phase 5.5 でクイックスタートの確認に拡張する）
test("トップページが表示される", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Peaktime/);
  await expect(page.getByRole("heading", { name: "Peaktime" })).toBeVisible();
});
