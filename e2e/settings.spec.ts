import { expect, test } from "@playwright/test";

// Phase 1.3 の完了条件: リロードしてもすべての設定が残っている
test("すべての設定がリロード後も残る", async ({ page }) => {
  // ヘッドレスの Chromium は許可を与えても Notification.permission が "denied" のままなので、
  // 許可された状態をスクリプトで再現する
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
  });
  await page.goto("/");

  // --- Timer パネル ---
  await page.getByRole("button", { name: "Timer", exact: true }).click();
  const timerPanel = page.getByRole("region", { name: "Timer" });
  await expect(timerPanel).toBeVisible();

  await timerPanel.getByRole("button", { name: /50 minute focus/ }).click();
  await timerPanel.getByRole("button", { name: "Increase Focus" }).click(); // 55
  await timerPanel.getByRole("button", { name: "Increase Short cooldown" }).click(); // 11
  await timerPanel.getByRole("button", { name: "Decrease Long cooldown" }).click(); // 25
  await timerPanel.getByRole("button", { name: "Decrease Sets before long cooldown" }).click(); // 3
  await timerPanel.getByLabel("Auto-start next phase").uncheck();

  // まだ始めていないので、新しい長さがすぐタイマーに反映される
  await expect(page.getByText("55:00")).toBeVisible();
  await expect(page.getByText("Set 1 of 3")).toBeVisible();

  // --- Settings パネル（開くと Timer パネルは閉じる） ---
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(timerPanel).toBeHidden();
  const settingsPanel = page.getByRole("region", { name: "Settings" });
  await settingsPanel.getByLabel("Music during cooldowns").selectOption("slower");
  await settingsPanel.getByLabel("Volume", { exact: true }).fill("42");
  await settingsPanel.getByLabel("Chime on phase change").uncheck();
  // 許可の確認を待ってから状態が変わる（非同期）ので、check() ではなくクリックしてから待つ
  await settingsPanel.getByLabel("Browser notifications").click();
  await expect(settingsPanel.getByLabel("Browser notifications")).toBeChecked();

  // --- リロード ---
  await page.reload();

  await expect(page.getByText("55:00")).toBeVisible();
  await expect(page.getByText("Set 1 of 3")).toBeVisible();

  await page.getByRole("button", { name: "Timer", exact: true }).click();
  await expect(timerPanel.getByText("55 min")).toBeVisible();
  await expect(timerPanel.getByText("11 min")).toBeVisible();
  await expect(timerPanel.getByText("25 min")).toBeVisible();
  await expect(timerPanel.locator("output").nth(3)).toHaveText("3");
  await expect(timerPanel.getByLabel("Auto-start next phase")).not.toBeChecked();
  // 55/11 はプリセットに一致しないので、どのプリセットも選ばれていない
  await expect(timerPanel.locator('[aria-pressed="true"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settingsPanel.getByLabel("Music during cooldowns")).toHaveValue("slower");
  await expect(settingsPanel.getByLabel("Volume", { exact: true })).toHaveValue("42");
  await expect(settingsPanel.getByLabel("Chime on phase change")).not.toBeChecked();
  await expect(settingsPanel.getByLabel("Browser notifications")).toBeChecked();
});

test("Escape でパネルを閉じ、フォーカスがツールバーのボタンに戻る", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Settings", exact: true });
  await toggle.click();
  await expect(page.getByRole("region", { name: "Settings" })).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Settings" })).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("通知が拒否されたら、オンにならずに理由を表示する", async ({ page }) => {
  await page.goto("/");
  // 拒否された状態を再現する
  await page.evaluate(() => {
    Object.defineProperty(Notification, "permission", { get: () => "denied" });
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const panel = page.getByRole("region", { name: "Settings" });
  await panel.getByLabel("Browser notifications").click();
  await expect(panel.getByLabel("Browser notifications")).not.toBeChecked();
  await expect(panel.getByRole("status")).toContainText("Notifications are blocked");
});
