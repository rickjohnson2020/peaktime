import { expect, test, type Page } from "@playwright/test";

// プレーヤーのカード（Phase 3.1）。YouTube の規約: 常に見える状態で 200×200px 以上。
// YouTube のスクリプトは偽物に差し替える（ネットワークに依存せず、呼び出しを記録できる）。

const FAKE_IFRAME_API = `
  window.__yt = { created: [], volumes: [] };
  window.YT = {
    Player: class {
      constructor(el, opts) {
        window.__yt.created.push(opts.playerVars);
        const iframe = document.createElement("iframe");
        iframe.title = "fake player";
        el.replaceWith(iframe);
        setTimeout(() => opts.events.onReady({ target: this }), 0);
      }
      setVolume(v) { window.__yt.volumes.push(v); }
      loadVideoById() {}
      cueVideoById() {}
      playVideo() {}
      pauseVideo() {}
      destroy() {}
    },
  };
  window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
`;

async function openWithFakeYouTube(page: Page) {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_IFRAME_API }),
  );
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Music player" })).toBeVisible();
}

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const viewport of [
  { width: 360, height: 740 },
  { width: 900, height: 700 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`${viewport.width}×${viewport.height}: プレーヤーは 200×200 以上で、画面内に見えていて、ほかの操作と重ならない`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openWithFakeYouTube(page);

    const card = (await page.getByRole("region", { name: "Music player" }).boundingBox())!;
    expect(card.width).toBeGreaterThanOrEqual(200);
    expect(card.height).toBeGreaterThanOrEqual(200);
    // 画面の外にはみ出していない
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.y).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(viewport.width);
    expect(card.y + card.height).toBeLessThanOrEqual(viewport.height);

    // ツールバー（nav）は画面幅いっぱいの箱でボタンは中央に寄っているので、ボタンごとに比べる
    const toolbarButtons = page.getByRole("navigation", { name: "Panels" }).getByRole("button");
    const others: [string, Box][] = [
      ["ring", (await page.getByText("Set 1 of 4").boundingBox())!],
      ["start", (await page.getByRole("button", { name: "Start" }).boundingBox())!],
      ...(await Promise.all(
        (await toolbarButtons.all()).map(async (b, i): Promise<[string, Box]> => [`toolbar button ${i}`, (await b.boundingBox())!]),
      )),
    ];
    for (const [name, box] of others) {
      expect(overlaps(card, box), name).toBe(false);
    }

    // パネルを開いても、プレーヤーを隠さない
    for (const panel of ["Timer", "Settings"]) {
      await page.getByRole("button", { name: panel, exact: true }).click();
      const box = (await page.getByRole("region", { name: panel }).boundingBox())!;
      if (viewport.width >= 1140) {
        expect(overlaps(card, box), `${panel} panel`).toBe(false);
      }
      await page.keyboard.press("Escape");
    }
  });
}

test("プレーヤーは1つだけ作られ、インライン再生と設定の音量で始まる", async ({ page }) => {
  await openWithFakeYouTube(page);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __yt: { created: unknown[] } }).__yt.created.length)).toBe(1);
  const yt = await page.evaluate(() => (window as unknown as { __yt: { created: object[]; volumes: number[] } }).__yt);
  expect(yt.created[0]).toMatchObject({ playsinline: 1, rel: 0 });
  expect(yt.volumes).toContain(70); // 設定の初期値
  // まだ何も読み込んでいないので、案内を出す
  await expect(page.getByText("Press Start to play a mix")).toBeVisible();
});
