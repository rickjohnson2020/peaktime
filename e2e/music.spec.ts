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

// BPM・ジャンルを変えてから曲を探し始めるまでの待ち（lib/useMusic.ts の SWITCH_DEBOUNCE_MS）より少し長く
const DEBOUNCE = 900;
const volumesOf = (page: Parameters<typeof ytCalls>[0]) =>
  page.evaluate(() => (window as unknown as { __yt: { volumes: number[] } }).__yt.volumes);

test("リングのバッジから Music パネルを開いてジャンルと BPM を変えると、その曲に3秒ずつのフェードで切り替わる", async ({ page }) => {
  const hard = [fakeTrack(50, { title: "Hard set", genre: "hard-techno", bpm: 150, bpm_min: 147, bpm_max: 155 })];
  const fakes = await installMusicFakes(page, (bpm, genre) => (genre === "hard-techno" ? hard : techno));
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();

  const badge = page.getByRole("button", { name: "128 BPM · Techno" });
  await badge.click();
  const panel = page.getByRole("region", { name: "Music", exact: true });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Hard techno" }).click();
  await panel.getByRole("button", { name: "150", exact: true }).click();
  await expect(page.getByRole("button", { name: "150 BPM · Hard techno" })).toBeVisible();

  // 続けて操作した途中の値（136）では探さず、操作が落ち着いてから1回だけ探す
  await page.clock.runFor(DEBOUNCE);
  await expect.poll(() => fakes.requests).toContain("?bpm=150&genre=hard-techno");
  expect(fakes.requests).not.toContain("?bpm=136&genre=hard-techno");

  // 3秒でフェードアウト → 読み込み → 3秒でフェードイン
  await page.clock.runFor(3_100);
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(hard[0].youtube_id);
  await page.clock.runFor(3_100);
  const volumes = await volumesOf(page);
  expect(volumes).toContain(0);
  expect(volumes.at(-1)).toBe(70);
  // プレーヤーの上の行に、流している曲の BPM（範囲）を出す
  await expect(page.getByRole("region", { name: "Music player" }).getByText("147–155 BPM")).toBeVisible();
});

test("BPM だけ変えても、より近い曲があれば切り替わる（範囲を広げた一覧に今の曲が残っていても）", async ({ page }) => {
  const t140 = fakeTrack(40, { title: "Peak 140", bpm: 140, bpm_min: 140, bpm_max: 140 });
  // 実際の API と同じく、140 の一覧にも幅を広げて 128 の曲が入る
  await installMusicFakes(page, (bpm) => (bpm === 140 ? [t140, ...techno] : techno));
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("region", { name: "Music player" }).locator(".player-card-bpm")).toHaveText(/^128 BPM/);

  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  await page.getByRole("region", { name: "Music", exact: true }).getByRole("button", { name: "140", exact: true }).click();
  await page.clock.runFor(DEBOUNCE);
  await page.clock.runFor(3_100);
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(t140.youtube_id);
});

test("BPM を少し変えただけで、より近い曲がなければ今の曲のまま", async ({ page }) => {
  const fakes = await installMusicFakes(page, () => techno);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  await page.getByRole("slider", { name: "BPM" }).fill("129");
  await page.clock.runFor(DEBOUNCE);
  await expect.poll(() => fakes.requests).toContain("?bpm=129&genre=techno");
  await page.clock.runFor(7_000);
  expect(await loads(page)).toHaveLength(1);
});

test("ジャンルを変えて BPM が範囲の外になったら、そのジャンルの範囲に寄せる", async ({ page }) => {
  await installMusicFakes(page, () => techno);
  await page.goto("/");
  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  const panel = page.getByRole("region", { name: "Music", exact: true });
  await expect(panel.getByText("Techno: 120–150 BPM")).toBeVisible();

  await panel.getByRole("button", { name: "Hard techno" }).click();
  await expect(page.getByRole("button", { name: "136 BPM · Hard techno" })).toBeVisible();
  await expect(panel.getByText("Hard techno: 136–165 BPM")).toBeVisible();
  const slider = panel.getByRole("slider", { name: "BPM" });
  await expect(slider).toHaveAttribute("min", "136");
  await expect(slider).toHaveAttribute("max", "165");
  // チップは、そのジャンルで集めている BPM 帯だけ
  await expect(panel.getByRole("button", { name: "124", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "160", exact: true })).toBeVisible();

  // 範囲の中なら、ジャンルを変えても BPM はそのまま
  await panel.getByRole("button", { name: "Techno", exact: true }).click();
  await expect(page.getByRole("button", { name: "136 BPM · Techno" })).toBeVisible();
});

test("タイマーを止めているときにジャンルを変えると、曲を読み込むだけで鳴らさず、再開で鳴る", async ({ page }) => {
  const hard = [fakeTrack(50, { genre: "hard-techno", bpm: 150, bpm_min: 147, bpm_max: 155 })];
  await installMusicFakes(page, (bpm, genre) => (genre === "hard-techno" ? hard : techno));
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  const before = (await ytCalls(page)).length;

  await page.getByRole("button", { name: "128 BPM · Techno" }).click();
  await page.getByRole("region", { name: "Music", exact: true }).getByRole("button", { name: "Hard techno" }).click();
  await page.clock.runFor(DEBOUNCE);
  await expect.poll(async () => (await ytCalls(page)).at(-1)).toEqual(expect.objectContaining({ type: "cue", id: hard[0].youtube_id }));
  const after = (await ytCalls(page)).slice(before);
  expect(after.some((c) => c.type === "load" || c.type === "play")).toBe(false);
  // 止まっているのでフェードもしない（すぐに読み込み、音量は設定のまま）
  expect(await volumesOf(page)).not.toContain(0);

  await page.keyboard.press("Escape"); // パネルを閉じてから操作する
  await page.getByRole("button", { name: "Resume" }).click();
  await expect.poll(async () => (await ytCalls(page)).at(-1)?.type).toBe("play");
});

test("その BPM とジャンルの曲がなければ、案内を出す", async ({ page }) => {
  await installMusicFakes(page, () => []);
  await page.goto("/");
  await expect(page.getByText("No mixes for this BPM and genre yet. Try another BPM.")).toBeVisible();
});

test("再生できない曲が4回続いたら次を試すのをやめて案内を出し、「Next mix」でもう一度試せる", async ({ page }) => {
  const four = [fakeTrack(1), fakeTrack(2), fakeTrack(3), fakeTrack(4), fakeTrack(5)];
  await installMusicFakes(page, () => four);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(() => loads(page)).toHaveLength(1);
  const card = page.getByRole("region", { name: "Music player" });

  for (let i = 0; i < 3; i++) await fireYt(page, "error"); // 3回までは次の曲へ進む
  await expect.poll(() => loads(page)).toHaveLength(4);
  await expect(card.getByRole("status")).toHaveCount(0);

  await fireYt(page, "error"); // 4回目でやめる
  await expect(card.getByRole("status")).toHaveText("Couldn't play these mixes. Try Next mix or another BPM.");
  expect(await loads(page)).toHaveLength(4);

  await card.getByRole("button", { name: "Next mix" }).click();
  await expect.poll(() => loads(page)).toHaveLength(5);
  await expect(card.getByRole("status")).toHaveCount(0);
});

test("曲の BPM には、Peaktime が付けた値で YouTube のデータではないことを添える", async ({ page }) => {
  await installMusicFakes(page, () => techno);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  const bpm = page.getByRole("region", { name: "Music player" }).locator(".player-card-bpm");
  await expect(bpm).toHaveAttribute("title", "BPM by Peaktime, not from YouTube");
  await expect(bpm).toHaveText(/128 BPM\s*, BPM by Peaktime, not from YouTube/);
});
