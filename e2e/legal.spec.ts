import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes } from "./helpers/fakes";

// Phase 5.2: About・Privacy・Terms。YouTube API の規約で必要なリンク・記載があり、タイマー画面から行き来できる。

const YT_TERMS = "https://www.youtube.com/t/terms";
const GOOGLE_PRIVACY = "https://policies.google.com/privacy";

test("About: 何のアプリか、音楽は YouTube から流していること、Pomodoro の商標の注記", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "About Peaktime" })).toBeVisible();
  await expect(page).toHaveTitle("About Peaktime · Peaktime");
  await expect(page.getByText("YouTube's official embedded player")).toBeVisible();
  await expect(
    page.getByText(
      "Pomodoro® and The Pomodoro Technique® are registered trademarks of Francesco Cirillo. Peaktime is not affiliated with Francesco Cirillo.",
    ),
  ).toBeVisible();
});

test("Privacy: localStorage だけ・アカウントなし・YouTube API Services と Google のプライバシーポリシー・解析", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await expect(page.getByText("local storage")).toBeVisible();
  await expect(page.getByText("Peaktime uses YouTube API Services", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Google Privacy Policy" })).toHaveAttribute("href", GOOGLE_PRIVACY);
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute("href", YT_TERMS);
  await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
});

test("Terms: YouTube の利用規約に同意する旨とリンク、Google のプライバシーポリシーへのリンク", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.getByText("you agree to be bound by the", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute("href", YT_TERMS);
  await expect(page.getByRole("link", { name: "Google Privacy Policy" })).toHaveAttribute("href", GOOGLE_PRIVACY);
});

test("外部のリンクは新しいタブで開き、ページ間とタイマー画面を行き来できる", async ({ page }) => {
  await page.goto("/terms");
  for (const link of await page.locator('a[target="_blank"]').all()) {
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  await page.getByRole("navigation", { name: "More about Peaktime" }).getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await page.getByRole("link", { name: "Back to timer" }).click();
  await expect(page).toHaveURL(/\/$/);
});

// PC の幅では body がスクロールしない（タイマー画面用）ので、そこで確かめる（1140px 未満はページ全体がスクロールできる）
test("縦が短い PC の画面でも、ページの中でスクロールして最後まで読める", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/privacy");
  const updated = page.getByText(/^Last updated:/);
  await expect(updated).not.toBeInViewport();
  // 人と同じようにホイールで動かす（scrollIntoView はスクリプトのスクロールなので、overflow: hidden でも動いてしまう）
  await page.mouse.move(640, 300);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 800);
  await expect(updated).toBeInViewport();
});

test("About・Privacy・Terms のページでは YouTube に接続しない", async ({ page }) => {
  const youtube: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("youtube.com")) youtube.push(r.url());
  });
  for (const path of ["/about", "/privacy", "/terms"]) await page.goto(path);
  expect(youtube).toEqual([]);
});

test("Settings パネルに、YouTube の利用規約と各ページへのリンクがある", async ({ page }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const footer = page.getByRole("navigation", { name: "About Peaktime" });
  await expect(footer.getByText("By using Peaktime, you agree to the")).toBeVisible();
  await expect(footer.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute("href", YT_TERMS);
  await footer.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
});

test("問い合わせ先のメールアドレスが、About・Privacy・Terms に mailto のリンクで出る", async ({ page }) => {
  for (const path of ["/about", "/privacy", "/terms"]) {
    await page.goto(path);
    const mail = page.getByRole("link", { name: "getpeaktime@gmail.com" });
    await expect(mail).toHaveAttribute("href", "mailto:getpeaktime@gmail.com");
    await expect(mail).not.toHaveAttribute("target", "_blank"); // 空のタブが残らないように
    await expect(page.getByText("will be added here before Peaktime launches")).toHaveCount(0);
  }
});

test("About に BPM とジャンルは Peaktime が付けたものだと書き、Terms に権利者の削除依頼の窓口がある", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByText("They are not provided by YouTube", { exact: false })).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Rights holders" })).toBeVisible();
  await expect(page.getByText("would like it removed from Peaktime", { exact: false })).toBeVisible();
});

test("Settings パネルから、件名の入ったメールでフィードバックを送れる", async ({ page }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "About Peaktime" }).getByRole("link", { name: "Send feedback" })).toHaveAttribute(
    "href",
    "mailto:getpeaktime@gmail.com?subject=Peaktime%20feedback",
  );
});
