import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes } from "./helpers/fakes";

// Phase 5.1: PWA。ホーム画面に追加できる（マニフェスト・アイコン・テーマカラー・iPhone 用の設定）。

test("マニフェストがあり、名前・表示方法・テーマカラー・アイコン（マスク可能を含む）がそろっている", async ({ page, request }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();

  const manifest = await (await request.get(href!)).json();
  expect(manifest).toMatchObject({
    name: "Peaktime",
    short_name: "Peaktime",
    start_url: "/",
    display: "standalone",
    theme_color: "#0a0e1a",
    background_color: "#0a0e1a",
  });
  const sizes = manifest.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? `:${i.purpose}` : ""}`);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512", "512x512:maskable"]));
  for (const icon of manifest.icons as { src: string }[]) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
});

test("iPhone 用のアイコンと設定、テーマカラー、favicon がある", async ({ page, request }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(apple!)).status()).toBe(200);
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Peaktime");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0a0e1a");
  const favicon = await request.get("/favicon.ico");
  expect(favicon.status()).toBe(200);
});
