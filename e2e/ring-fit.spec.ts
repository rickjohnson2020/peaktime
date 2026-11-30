import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration } from "./helpers/fakes";

// リングの中の表示（フェーズ名・残り時間・セット数・BPM のバッジ）が、円からはみ出さないこと。
// iPhone の Safari の表示領域（上下のバーを除いた大きさ）を含めて確かめる。

const VIEWPORTS = [
  { name: "iPhone SE（Safari）", width: 375, height: 553 },
  { name: "iPhone 13〜15（Safari）", width: 390, height: 664 },
  { name: "Android（360×740）", width: 360, height: 740 },
  { name: "タブレット", width: 900, height: 700 },
  { name: "PC", width: 1280, height: 800 },
];

for (const vp of VIEWPORTS) {
  test(`${vp.name}: リングの中の表示が円からはみ出さない（長いジャンル名・120分でも）`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await installMusicFakes(page, () => [fakeTrack(1)]);
    // いちばん長い表示: 120分の作業、174 BPM · Drum & bass
    await page.addInitScript(() => {
      localStorage.setItem(
        "peaktime.settings.v1",
        JSON.stringify({ workMin: 120, bpm: 174, genre: "drum-and-bass" }),
      );
    });
    await page.goto("/");
    await expect(page.getByText("120:00")).toBeVisible();

    const ring = (await page.locator(".ring-size").boundingBox())!;
    const cx = ring.x + ring.width / 2;
    const cy = ring.y + ring.height / 2;
    // 線の太さ（直径の3%）の内側
    const radius = (ring.width / 2) * 0.94;

    const parts = {
      phase: page.getByRole("main").getByText("Focus", { exact: true }),
      time: page.getByText("120:00"),
      set: page.getByText("Set 1 of 4"),
      badge: page.locator(".bpm-badge-pill"),
    };
    for (const [name, locator] of Object.entries(parts)) {
      const box = (await locator.boundingBox())!;
      for (const [x, y] of [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ]) {
        const distance = Math.hypot(x - cx, y - cy);
        expect(distance, `${name} corner (${Math.round(x)}, ${Math.round(y)}) ring=${Math.round(ring.width)}`).toBeLessThanOrEqual(radius);
      }
    }
  });
}

test("iPhone SE（Safari）: リングは 220px 以上を保ち、ページを縦にスクロールしてプレーヤーまで届く", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");

  const ring = (await page.locator(".ring-size").boundingBox())!;
  expect(ring.width).toBeGreaterThanOrEqual(220);

  const { scrollHeight, innerHeight } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  expect(scrollHeight).toBeGreaterThan(innerHeight);

  // スクロールすれば、プレーヤー（200×200 以上）が画面の中に収まる
  const iframe = page.getByRole("region", { name: "Music player" }).locator("iframe");
  await iframe.scrollIntoViewIfNeeded();
  const box = (await iframe.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(200);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(553);
});

test("iPhone 13〜15（Safari）: 始めたあとはスクロールなしで1画面に収まる。始める前もクイックスタートは最初の画面に見える", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  await waitForHydration(page);
  // 始める前: クイックスタートのぶん少しスクロールが出てもよいが、プリセットはスクロールせずに押せる
  const quick = (await page.getByRole("group", { name: "Quick start" }).boundingBox())!;
  expect(quick.y + quick.height).toBeLessThanOrEqual(664);

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("group", { name: "Quick start" })).toHaveCount(0);
  const { scrollHeight, innerHeight } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  expect(scrollHeight).toBeLessThanOrEqual(innerHeight);
});
