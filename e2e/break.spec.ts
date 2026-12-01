import { expect, test, type Page } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration, ytCalls } from "./helpers/fakes";

// Phase 3.3: 休憩中は設定に応じて、一時停止 / 音量を下げる（30%）/ 遅いミックス（BPM - 15）に切り替える。
// 作業に戻ったら元に戻す。休憩の出入りは3秒のフェード。

const work = [fakeTrack(1), fakeTrack(2)];
const slow = [fakeTrack(80, { title: "Slow mix", bpm: 120, bpm_min: 120, bpm_max: 120 })];

async function startWith(page: Page, breakMode: string) {
  await page.clock.install();
  // 実際の API と同じく、どちらの一覧にも幅を広げてもう一方の曲が入る（今の曲が一覧に残っていても切り替わることを確かめる）
  const fakes = await installMusicFakes(page, (bpm) => (bpm === 120 ? [...slow, ...work] : [...work, ...slow]));
  await page.addInitScript((mode) => {
    localStorage.setItem("peaktime.settings.v1", JSON.stringify({ breakMode: mode, chime: false }));
  }, breakMode);
  await page.goto("/");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(async () => (await ytCalls(page)).filter((c) => c.type === "load")).toHaveLength(1);
  return fakes;
}

// 時計の進め方: 25分などの長い早送りは fastForward、フェード（3秒）の確認は runFor。
// fastForward は途中のタイマーを最大1回しか動かさないので、フェードの途中の音量が記録されないことがある。
const volumes = (page: Page) =>
  page.evaluate(() => (window as unknown as { __yt: { volumes: number[] } }).__yt.volumes);
const lastVolume = async (page: Page) => (await volumes(page)).at(-1);

test("音量を下げる: 休憩に入ると3秒で30%まで下げ、作業に戻ると元の音量に戻す", async ({ page }) => {
  await startWith(page, "quiet");
  await page.clock.fastForward("25:01");
  await expect(page.getByRole("main").getByText("Short cooldown", { exact: true })).toBeVisible();
  await page.clock.runFor(3_100);
  await expect.poll(() => lastVolume(page)).toBe(21); // 70 × 30%
  // 途中の音量を経由している（いきなり変えていない）
  expect((await volumes(page)).some((v) => v > 21 && v < 70)).toBe(true);

  await page.clock.fastForward("05:00");
  await expect(page.getByRole("main").getByText("Focus", { exact: true })).toBeVisible();
  await page.clock.runFor(3_100);
  await expect.poll(() => lastVolume(page)).toBe(70);
});

test("遅いミックス: 休憩中は BPM を15下げた曲（ジャンルの範囲の下限まで。techno は120）に切り替え、バッジにも出し、作業に戻ると元の BPM の曲に戻す", async ({ page }) => {
  const fakes = await startWith(page, "slower");
  await page.clock.fastForward("25:01");
  await expect(page.getByRole("button", { name: "120 BPM · Techno" })).toBeVisible();
  await page.clock.runFor(900); // 曲を探し始めるまでの待ち（SWITCH_DEBOUNCE_MS）
  await expect.poll(() => fakes.requests).toContain("?bpm=120&genre=techno");
  await page.clock.runFor(3_100);
  await expect.poll(async () => (await ytCalls(page)).filter((c) => c.type === "load").at(-1)?.id).toBe(slow[0].youtube_id);

  await page.clock.fastForward("05:00");
  await expect(page.getByRole("button", { name: "128 BPM · Techno" })).toBeVisible();
  await page.clock.runFor(4_000);
  await expect
    .poll(async () => work.map((t) => t.youtube_id).includes((await ytCalls(page)).filter((c) => c.type === "load").at(-1)?.id ?? ""))
    .toBe(true);
});

test("一時停止: 休憩に入るとフェードアウトして止め、休憩中に再開しても鳴らさず、作業に戻ると再生する", async ({ page }) => {
  await startWith(page, "pause");
  await page.clock.fastForward("25:01");
  await page.clock.runFor(3_100);
  await expect.poll(async () => (await ytCalls(page)).at(-1)?.type).toBe("pause");
  expect(await lastVolume(page)).toBe(0);

  // 休憩中にタイマーを一時停止 → 再開しても、音楽は鳴らさない
  const before = (await ytCalls(page)).length;
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  expect((await ytCalls(page)).slice(before).some((c) => c.type === "play")).toBe(false);

  // 休憩が終わると再生し、フェードインする
  await page.clock.fastForward("05:00");
  await expect.poll(async () => (await ytCalls(page)).at(-1)?.type).toBe("play");
  await page.clock.runFor(3_100);
  await expect.poll(() => lastVolume(page)).toBe(70);
});

test("リングの中の時間を押すと Timer パネルが開き、Escape で閉じると時間のボタンにフォーカスが戻る", async ({ page }) => {
  await installMusicFakes(page, () => work);
  await page.goto("/");
  // 読み上げの名前は、見えている文字のあとに「Timer settings」（見えている文字を名前に含める: WCAG 2.5.3）
  const timerButton = page.getByRole("button", { name: /^Focus\s*25:00\s*Set 1 of 4\s*,\s*Timer settings$/ });
  await timerButton.click();
  await expect(page.getByRole("region", { name: "Timer", exact: true })).toBeVisible();
  await expect(timerButton).toHaveAttribute("aria-expanded", "true");
  // タイマーは動き出さない（開始・停止は Start ボタン）
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Timer", exact: true })).toBeHidden();
  await expect(timerButton).toBeFocused();
});
