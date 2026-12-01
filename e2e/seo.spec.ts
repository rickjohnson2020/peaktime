import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes } from "./helpers/fakes";

// Phase 5.6: SNS で共有したときの表示（OG 画像・タイトル・説明文）と、検索エンジン向けの robots.txt・サイトマップ。

const SITE = "https://getpeaktime.app";

test("OG と Twitter のメタ情報があり、OG 画像は公開ドメインの絶対 URL で、1200×630 の PNG", async ({ page, request }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  const meta = (selector: string) => page.locator(selector).first().getAttribute("content");

  expect(await meta('meta[property="og:title"]')).toBe("Peaktime");
  expect(await meta('meta[property="og:description"]')).toBe("Peaktime — a Pomodoro-style focus timer with DJ mixes at your BPM.");
  expect(await meta('meta[property="og:url"]')).toBe(`${SITE}`);
  expect(await meta('meta[property="og:image:width"]')).toBe("1200");
  expect(await meta('meta[property="og:image:height"]')).toBe("630");
  expect(await meta('meta[property="og:image:alt"]')).toContain("Warm up. Peak. Cool down. Repeat.");
  expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");

  const image = (await meta('meta[property="og:image"]'))!;
  expect(image.startsWith(`${SITE}/opengraph-image`)).toBe(true);
  // 同じパスを、テスト中のサーバーから取って中身を確かめる
  const res = await request.get(new URL(image).pathname + new URL(image).search);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});

test("robots.txt はページを許可して API を除き、サイトマップに4つのページがある", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["", "/about", "/privacy", "/terms"]) expect(sitemap).toContain(`<loc>${SITE}${path}</loc>`);
});
