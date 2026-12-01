import { expect, test, type Page } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration, ytCalls } from "./helpers/fakes";

// Phase 4: Build-up（Tempo ramp）。作業を steps 個のステージに分け、ステージごとに BPM の違うミックスに切り替える。
// 完了条件（TASKS.md 4.3）: 25分で 124 → 140 を3ステップにすると、0分・約8分20秒・約16分40秒で曲が切り替わる。

const at = (n: number, bpm: number) => fakeTrack(n, { title: `Mix ${bpm}`, bpm, bpm_min: bpm, bpm_max: bpm });
const byBpm: Record<number, ReturnType<typeof fakeTrack>> = { 124: at(124, 124), 128: at(128, 128), 132: at(132, 132), 136: at(136, 136), 140: at(140, 140) };

const loads = async (page: Page) => (await ytCalls(page)).filter((c) => c.type === "load").map((c) => c.id);
// 曲を探し始めるまでの待ち（0.8秒）＋ フェードアウト（3秒）
const SWITCH = 3_900;

async function open(page: Page, settings: object) {
  await page.clock.install();
  const fakes = await installMusicFakes(page, (bpm) => (byBpm[bpm] ? [byBpm[bpm]] : []));
  await page.addInitScript((s) => localStorage.setItem("peaktime.settings.v1", JSON.stringify(s)), { chime: false, ...settings });
  await page.goto("/");
  await waitForHydration(page);
  return fakes;
}

test("25分・124 → 140・3ステップ: 0分・8分20秒・16分40秒で 124 / 132 / 140 の曲に切り替わり、バッジとステージ名も変わる", async ({ page }) => {
  await open(page, { rampEnabled: true, startBpm: 124, endBpm: 140, steps: 3 });
  // 作業中は Focus の代わりにステージ名だけを出す（読み上げには Focus を残す）
  await expect(page.locator(".timer-button").getByText("Focus", { exact: true })).toHaveCount(0);
  const ring = page.locator(".timer-button");
  await expect(ring.getByText("Warm-up", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "124 BPM · Techno" })).toBeVisible();

  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(() => loads(page)).toEqual([byBpm[124].youtube_id]);

  // 8分19秒ではまだ Warm-up
  await page.clock.fastForward("08:19");
  await expect(ring.getByText("Warm-up", { exact: true })).toBeVisible();

  await page.clock.fastForward("00:02"); // 8分21秒
  await expect(ring.getByText("Build-up", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "132 BPM · Techno" })).toBeVisible();
  await page.clock.runFor(SWITCH);
  await expect.poll(() => loads(page)).toEqual([byBpm[124].youtube_id, byBpm[132].youtube_id]);

  await expect(page.locator("[aria-live=polite][aria-atomic=true]")).toHaveText(/^Focus, Build-up\. /);

  await page.clock.fastForward("08:20"); // 16分41秒より後
  await expect(ring.getByText("Peak", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "140 BPM · Techno" })).toBeVisible();
  await page.clock.runFor(SWITCH);
  await expect
    .poll(() => loads(page))
    .toEqual([byBpm[124].youtube_id, byBpm[132].youtube_id, byBpm[140].youtube_id]);
});

test("Build-up をオンにすると、開始・終了の BPM とステップ数を選べ、プレビューが出る", async ({ page }) => {
  await open(page, {});
  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  const panel = page.getByRole("region", { name: "Music", exact: true });
  await panel.getByRole("checkbox", { name: /Build-up/ }).click();
  await expect(panel.getByRole("checkbox", { name: /Build-up/ })).toBeChecked();

  // 選んだ BPM のスライダーとチップは、開始・終了のスライダーに入れ替わる
  await expect(panel.getByRole("slider", { name: "BPM", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("slider", { name: "Start BPM" })).toHaveValue("124");
  await expect(panel.getByRole("slider", { name: "End BPM" })).toHaveValue("140");
  await expect(panel.getByText("Warm-up 124 → 132 → Peak 140 over 25 min")).toBeVisible();

  await panel.getByRole("button", { name: "Increase Steps" }).click();
  await expect(panel.getByText("Warm-up 124 → 128 → 136 → Peak 140 over 25 min")).toBeVisible();

  // バッジとステージ名も、最初のステージに合わせる
  await expect(page.getByRole("button", { name: "124 BPM · Techno" })).toBeVisible();
  await expect(page.locator(".timer-button").getByText("Warm-up", { exact: true })).toBeVisible();

  // スライダーもジャンルの範囲の中だけ（techno は 120〜150）
  await expect(panel.getByRole("slider", { name: "End BPM" })).toHaveAttribute("max", "150");
});

test("クイックスタートの Build-up: 124 の曲から始まり、Build-up の設定が保存される", async ({ page }) => {
  await page.clock.install();
  const fakes = await installMusicFakes(page, (bpm) => (byBpm[bpm] ? [byBpm[bpm]] : []));
  await page.goto("/");
  await waitForHydration(page);
  await expect.poll(() => fakes.requests).toContain("?bpm=124&genre=techno"); // 最初のステージの一覧を先に取っておく
  await expect.poll(() => page.evaluate(() => (window as unknown as { __yt: { player: unknown } }).__yt?.player !== null)).toBe(true);
  await page.clock.runFor(10);

  await page.getByRole("group", { name: "Quick start" }).getByRole("button", { name: /^Build-up/ }).click();
  expect(await loads(page)).toEqual([byBpm[124].youtube_id]);
  await expect(page.locator(".timer-button").getByText("Warm-up", { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("peaktime.settings.v1") ?? "{}"));
  expect(saved).toMatchObject({ rampEnabled: true, startBpm: 124, endBpm: 140, steps: 3, genre: "techno" });
});

test("休憩中（音量を下げる）は最後のステージの曲のまま、次の作業で Warm-up に戻る", async ({ page }) => {
  await open(page, { rampEnabled: true, startBpm: 124, endBpm: 140, steps: 2, breakMode: "quiet" });
  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.fastForward("12:31");
  await page.clock.runFor(SWITCH);
  await expect.poll(async () => (await loads(page)).at(-1)).toBe(byBpm[140].youtube_id);

  await page.clock.fastForward("12:30"); // 休憩に入る
  await expect(page.getByRole("main").getByText("Short cooldown", { exact: true })).toBeVisible();
  await page.clock.runFor(SWITCH);
  expect((await loads(page)).at(-1)).toBe(byBpm[140].youtube_id);

  await page.clock.fastForward("05:00"); // 次の作業
  await expect(page.locator(".timer-button").getByText("Warm-up", { exact: true })).toBeVisible();
  await page.clock.runFor(SWITCH);
  await expect.poll(async () => (await loads(page)).at(-1)).toBe(byBpm[124].youtube_id);
});
