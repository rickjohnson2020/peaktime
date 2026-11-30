import { expect, test } from "@playwright/test";

// タイマー画面が表示され、Start で動き出すことを確認する（Phase 5.5 でクイックスタートの確認に拡張する）
test("タイマー画面が表示され、Start でカウントダウンが始まる", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Peaktime/);
  await expect(page.getByText("25:00")).toBeVisible();
  await expect(page.getByText("Set 1 of 4")).toBeVisible();

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  // 秒は切り上げ表示なので、1秒強たてば 24:59 になる
  await expect(page.getByText("24:59")).toBeVisible({ timeout: 3000 });
  await expect(page).toHaveTitle(/^24:5\d · Focus · Peaktime$/);

  await page.getByRole("button", { name: "Skip" }).click();
  // 読み上げ用のテキストや Timer パネルにも同じ語があるので、main の中を完全一致で探す
  await expect(page.getByRole("main").getByText("Short cooldown", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible(); // 動いたまま進む
});
