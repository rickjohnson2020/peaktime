import { expect, test, type Page } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration } from "./helpers/fakes";

// Phase 5.3: アクセス解析のイベント（セッション開始・クイックスタート・Build-up・曲のスキップ）。
// Vercel Web Analytics の送信用スクリプトは止め、送る前にたまる window.vaq を読んで確かめる。

type Queued = [string, { name?: string; data?: Record<string, unknown> }];

async function events(page: Page) {
  const q = await page.evaluate(() => ((window as unknown as { vaq?: unknown[] }).vaq ?? []) as unknown[]);
  return (q as Queued[]).filter(([kind]) => kind === "event").map(([, e]) => ({ name: e.name, data: e.data ?? null }));
}

test.beforeEach(async ({ page }) => {
  await page.route("**/_vercel/insights/**", (route) => route.abort());
  await installMusicFakes(page, () => [fakeTrack(1), fakeTrack(2)]);
  await page.goto("/");
  await waitForHydration(page);
});

test("Start でセッション開始、再開ではもう一度数えない", async ({ page }) => {
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  expect(await events(page)).toEqual([{ name: "session_start", data: { source: "start", build_up: false } }]);
});

test("クイックスタートは、使ったプリセットとセッション開始を記録する", async ({ page }) => {
  await page.getByRole("group", { name: "Quick start" }).getByRole("button", { name: /^Build-up/ }).click();
  expect(await events(page)).toEqual([
    { name: "quick_start", data: { preset: "build-up" } },
    { name: "session_start", data: { source: "quick_start", build_up: true } },
  ]);
});

test("Build-up をオンにしたとき（オフにしたときは記録しない）と、曲のスキップ", async ({ page }) => {
  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  const toggle = page.getByRole("region", { name: "Music", exact: true }).getByRole("checkbox", { name: /Build-up/ });
  await toggle.click();
  await toggle.click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Start" }).click();
  const card = page.getByRole("region", { name: "Music player" });
  await card.getByRole("button", { name: "Next mix" }).click();
  await card.getByRole("button", { name: "Not for me" }).click();

  expect((await events(page)).filter((e) => e.name !== "session_start")).toEqual([
    { name: "build_up_enabled", data: null },
    { name: "mix_skipped", data: { reason: "next" } },
    { name: "mix_skipped", data: { reason: "not_for_me" } },
  ]);
});
