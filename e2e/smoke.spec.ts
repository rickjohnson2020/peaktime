import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration, ytCalls } from "./helpers/fakes";

// スモークテスト（TASKS.md 5.5）: ページを開く → クイックスタートを押す → タイマーが動き、プレーヤーが読み込まれる。
// YouTube と曲の API は偽物に差し替える（外部のサービスに依存しないように）。
test("ページを開いてクイックスタートを押すと、タイマーが動き、プレーヤーに曲が読み込まれる", async ({ page }) => {
  await installMusicFakes(page, (bpm, genre) => [fakeTrack(1, { genre: genre as "techno", bpm, bpm_min: bpm, bpm_max: bpm })]);
  await page.goto("/");
  await waitForHydration(page);
  await page.getByRole("group", { name: "Quick start" }).getByRole("button", { name: /^Peak/ }).click();

  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(page.getByText("24:59")).toBeVisible({ timeout: 3000 });
  await expect.poll(async () => (await ytCalls(page)).filter((c) => c.type === "load")).toHaveLength(1);
  await expect(page.getByRole("region", { name: "Music player" }).getByText("♪ Mix number 1")).toBeVisible();
  await expect(page.getByRole("region", { name: "Music player" }).locator("iframe")).toBeVisible();
});

// タイマー画面が表示され、Start で動き出すことを確認する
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
