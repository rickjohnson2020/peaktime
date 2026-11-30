import { expect, test } from "@playwright/test";

import { fakeTrack, fireYt, installMusicFakes, ytCalls } from "./helpers/fakes";

// Phase 3.2: Start → 今の BPM とジャンルの曲を取得 → ランダムな位置から再生。次の曲・この曲はいらない。

const techno = [fakeTrack(1), fakeTrack(2), fakeTrack(3)];
const loads = async (page: Parameters<typeof ytCalls>[0]) =>
  (await ytCalls(page)).filter((c) => c.type === "load");

test.beforeEach(async ({ page }) => {
  await page.clock.install();
});

test("Start で1本目を長さの 0〜40% の位置から再生し、曲名を出す", async ({ page }) => {
  const fakes = await installMusicFakes(page, () => techno);
  await page.goto("/");
  await expect(page.getByText("Press Start to play a mix")).toBeVisible();
  expect(fakes.requests).toContain("?bpm=128&genre=techno"); // 開いたときに先に取得しておく

  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(() => loads(page)).toHaveLength(1);
  const [first] = await loads(page);
  expect(first.id).toBe(techno[0].youtube_id);
  expect(first.start).toBeGreaterThanOrEqual(0);
  expect(first.start).toBeLessThan(3600 * 0.4);

  const card = page.getByRole("region", { name: "Music player" });
  await expect(card.getByText("♪ Mix number 1")).toBeVisible();
  await expect(page.locator("header").getByText("♪ Mix number 1")).toBeVisible();
});

test("Pause で止め、Resume で同じ曲を再開する（読み込み直さない）", async ({ page }) => {
  await installMusicFakes(page, () => techno);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  const calls = await ytCalls(page);
  expect(calls.filter((c) => c.type === "load")).toHaveLength(1);
  expect(calls.map((c) => c.type)).toEqual(expect.arrayContaining(["pause", "play"]));
});

test("次の曲・曲の終わり・再生できない曲で、次の曲へ進む", async ({ page }) => {
  await installMusicFakes(page, () => techno);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Next mix" }).click();
  await expect.poll(async () => (await loads(page)).map((c) => c.id)).toEqual([techno[0].youtube_id, techno[1].youtube_id]);

  await fireYt(page, "ended");
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(techno[2].youtube_id);

  // 全部聴いたので、いちばん前に聴いた曲（1本目）に戻る
  await fireYt(page, "error");
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(techno[0].youtube_id);
});

test("この曲はいらない: 次の曲へ進み、リロードしても二度と流さない", async ({ page }) => {
  // 2本だけにして、「いらない」で除かれたのか「最近聴いた」で後回しになったのかを区別する
  const two = techno.slice(0, 2);
  await installMusicFakes(page, () => two);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Not for me" }).click();
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(two[1].youtube_id);

  await page.reload();
  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(() => loads(page)).toHaveLength(1);
  // 2本とも最近聴いた曲。「いらない」がなければ、いちばん前に聴いた1本目が選ばれるはず。
  // 1本目は「いらない」なので、2本目が選ばれる
  expect((await loads(page))[0].id).toBe(two[1].youtube_id);
});

test("リングのバッジから Music パネルを開いて BPM とジャンルを変えると、その曲に3秒ずつのフェードで切り替わる", async ({ page }) => {
  const hard = [fakeTrack(50, { title: "Hard set", genre: "hard-techno", bpm: 150, bpm_min: 147, bpm_max: 155 })];
  const fakes = await installMusicFakes(page, (bpm, genre) => (genre === "hard-techno" ? hard : techno));
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();

  const badge = page.getByRole("button", { name: "128 BPM · Techno" });
  await badge.click();
  const panel = page.getByRole("region", { name: "Music", exact: true });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "150", exact: true }).click();
  await panel.getByRole("button", { name: "Hard techno" }).click();
  await expect(page.getByRole("button", { name: "150 BPM · Hard techno" })).toBeVisible();
  await expect.poll(() => fakes.requests).toContain("?bpm=150&genre=hard-techno");

  // 3秒でフェードアウト → 読み込み → 3秒でフェードイン
  await page.clock.fastForward(3_100);
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(hard[0].youtube_id);
  await page.clock.fastForward(3_100);
  const volumes = await page.evaluate(() => (window as unknown as { __yt: { volumes: number[] } }).__yt.volumes);
  expect(volumes).toContain(0);
  expect(volumes.at(-1)).toBe(70);
});

test("その BPM とジャンルの曲がなければ、案内を出す", async ({ page }) => {
  await installMusicFakes(page, () => []);
  await page.goto("/");
  await expect(page.getByText("No mixes for this BPM and genre yet. Try another BPM.")).toBeVisible();
});
