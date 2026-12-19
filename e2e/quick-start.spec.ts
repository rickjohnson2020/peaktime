import { expect, test, type Page } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration, ytCalls } from "./helpers/fakes";

// Phase 3.4: クイックスタート。ページを開いてから最初に始めるまで、Start ボタンの下にプリセットを出す。
// 1回押すと、BPM・ジャンル・時間を設定に入れて保存し、同じ操作の中でタイマーと音楽を始める。

const house = [fakeTrack(1, { title: "House mix", genre: "house", bpm: 128, bpm_min: 128, bpm_max: 128 })];
// 実際の API の並び順と同じく、±4 の中では Staff pick（137）が、距離0の曲（140）より先に来る。
// 1本目に Staff pick を選んだあと、「より近い曲がある」として切り替え直さないことを確かめるため
const techno140 = [
  fakeTrack(2, { title: "Peak mix", bpm: 137, bpm_min: 137, bpm_max: 137, is_staff_pick: true }),
  fakeTrack(4, { title: "Exact 140", bpm: 140, bpm_min: 140, bpm_max: 140 }),
];
const techno128 = [fakeTrack(3)];

function tracksFor(bpm: number, genre: string) {
  if (genre === "house") return house;
  return bpm === 140 ? techno140 : techno128;
}

const loads = async (page: Page) => (await ytCalls(page)).filter((c) => c.type === "load");
const quickStart = (page: Page) => page.getByRole("group", { name: "Quick start" });

test("初めて開くとプリセットが3つ出て、その曲の一覧を先に取っておく", async ({ page }) => {
  const fakes = await installMusicFakes(page, tracksFor);
  await page.goto("/");
  const group = quickStart(page);
  await expect(group.getByRole("button")).toHaveCount(3);
  // 読み上げの名前は、見えている文字（Warm-up / 128 · House）を含み、狭い画面で隠す時間も添える（WCAG 2.5.3）
  await expect(group.getByRole("button", { name: /^Warm-up\s*,\s*128 · House\s*,\s*25 minute focus, 5 minute cooldown$/ })).toBeVisible();
  // 見えている文字（PC の幅なので「· 25/5」も出る）
  const buttons = group.getByRole("button");
  await expect(buttons.nth(0)).toHaveText(/^Warm-up.*128 · House · 25\/5/);
  await expect(buttons.nth(1)).toHaveText(/^Peak.*140 · Techno · 25\/5/);
  await expect(buttons.nth(2)).toHaveText(/^Build-up.*124→140 · Techno · 25\/5/);
  await expect.poll(() => fakes.requests).toEqual(expect.arrayContaining(["?bpm=128&genre=house", "?bpm=140&genre=techno"]));
});

test("Peak を1回押すと、設定を保存して、タイマーと 140 · Techno の曲がすぐ始まる", async ({ page }) => {
  await page.clock.install();
  const fakes = await installMusicFakes(page, tracksFor);
  await page.goto("/");
  await waitForHydration(page);
  await expect.poll(() => fakes.requests).toContain("?bpm=140&genre=techno");

  // プレーヤーの準備ができるのを待つ（準備の前の操作は、準備ができてから実行される）
  await expect.poll(() => page.evaluate(() => (window as unknown as { __yt: { player: unknown } }).__yt?.player !== null)).toBe(true);
  await page.clock.runFor(10);

  await quickStart(page).getByRole("button", { name: /Peak/ }).click();

  // 先に取っておいた一覧から、押した操作の中で読み込む（待たずに確かめる）。
  // 一覧が届くのを待ってから読み込むと、iPhone の Safari では操作の外になり、自動再生が止められるため
  expect(await loads(page)).toHaveLength(1);
  expect((await loads(page))[0].id).toBe(techno140[0].youtube_id);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(page.getByRole("button", { name: "140 BPM · Techno" })).toBeVisible();
  await expect(page.getByRole("main").getByText("25:00")).toBeVisible();
  // 始めたら消える
  await expect(quickStart(page)).toHaveCount(0);

  // 設定として保存されている
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("peaktime.settings.v1") ?? "{}"));
  expect(saved).toMatchObject({ bpm: 140, genre: "techno", workMin: 25, shortMin: 5, longMin: 15 });

  // 設定の反映のあとで、同じ一覧の曲に切り替え直さない
  await page.clock.runFor(5_000);
  expect(await loads(page)).toHaveLength(1);
  await page.clock.runFor(1_000);
  await expect(page.getByRole("main").getByText("24:5", { exact: false })).toBeVisible();
});

test("一覧が届く前に押しても、届いたら鳴らす", async ({ page }) => {
  await installMusicFakes(page, tracksFor);
  // house の一覧だけ遅らせる
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/tracks?bpm=128&genre=house", async (route) => {
    await gate;
    await route.fulfill({ json: { tracks: house, widenedTo: 4 } });
  });
  await page.goto("/");
  await waitForHydration(page);
  await quickStart(page).getByRole("button", { name: /Warm-up/ }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  expect(await loads(page)).toHaveLength(0);

  release();
  await expect.poll(async () => (await loads(page)).at(-1)?.id).toBe(house[0].youtube_id);
});

test("Start で始めてもプリセットは消え、リロードするとまた出る", async ({ page }) => {
  await installMusicFakes(page, tracksFor);
  await page.goto("/");
  await waitForHydration(page);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(quickStart(page)).toHaveCount(0);
  // リセットしても、もう出さない
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(quickStart(page)).toHaveCount(0);

  await page.reload();
  await expect(quickStart(page)).toBeVisible();
});

for (const vp of [
  { name: "iPhone SE", width: 375, height: 553 },
  { name: "iPhone 13〜15", width: 390, height: 664 },
  { name: "PC", width: 1280, height: 800 },
]) {
  test(`${vp.name}: プリセットはボタンやツールバーと重ならず、44px 以上の高さがある`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await installMusicFakes(page, tracksFor);
    await page.goto("/");
    const buttons = quickStart(page).getByRole("button");
    const boxes = await Promise.all([0, 1, 2].map(async (i) => (await buttons.nth(i).boundingBox())!));
    const start = (await page.getByRole("button", { name: "Start" }).boundingBox())!;
    const toolbar = (await page.getByRole("navigation", { name: "Panels" }).boundingBox())!;
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y).toBeGreaterThanOrEqual(start.y + start.height);
      expect(box.y + box.height).toBeLessThanOrEqual(toolbar.y);
    }
    // 3つ横に並ぶ（折り返さない）
    expect(boxes[1].y).toBe(boxes[0].y);
    expect(boxes[2].y).toBe(boxes[0].y);
  });
}

test("始める前は、プリセットの下に YouTube の利用規約とプライバシーポリシーへの同意の一文が出て、始めたら消える", async ({ page }) => {
  await installMusicFakes(page, tracksFor);
  await page.goto("/");
  await waitForHydration(page);
  const consent = page.getByText("By starting, you agree to the");
  await expect(consent).toBeVisible();
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" }).first()).toHaveAttribute("href", "https://www.youtube.com/t/terms");
  await expect(page.getByRole("main").getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");

  await page.getByRole("button", { name: "Start" }).click();
  await expect(consent).toHaveCount(0);
});
