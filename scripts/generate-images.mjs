// 画像を作る（`npm run images`）。Playwright の Chromium で描画して撮るので、追加の画像ライブラリは要らない。
// - public/icons/*.svg → PWA とブラウザ用のアイコン（PNG・ICO）
// - public/og/og.html → OG 画像（SNS で共有したときに出る画像、app/opengraph-image.png）。フォントの Jost は Google Fonts から読む
// 元の SVG・HTML を変えたら、これを実行して生成物もコミットする。

import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";

const FAVICON_PNG = path.join(tmpdir(), "peaktime-favicon-32.png");

const OUTPUTS = [
  { svg: "public/icons/icon.svg", out: "public/icons/icon-192.png", size: 192 },
  { svg: "public/icons/icon.svg", out: "public/icons/icon-512.png", size: 512 },
  { svg: "public/icons/icon-maskable.svg", out: "public/icons/icon-maskable-512.png", size: 512 },
  // iPhone のホーム画面用。iOS は透過を黒で塗るので、角まで塗ったマスク可能版を使う（角は iOS が丸める）
  { svg: "public/icons/icon-maskable.svg", out: "app/apple-icon.png", size: 180 },
  { svg: "public/icons/icon.svg", out: FAVICON_PNG, size: 32 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { svg, out, size } of OUTPUTS) {
  const markup = await readFile(svg, "utf8");
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${markup.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`wrote ${out}`);
}
// OG 画像（1200×630）。Web フォントの読み込みを待ってから撮る
await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(new URL("../public/og/og.html", import.meta.url).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "app/opengraph-image.png" });
console.log("wrote app/opengraph-image.png");

await browser.close();

// favicon.ico: PNG をそのまま1枚入れた ICO（今のブラウザはすべて読める）
const png = await readFile(FAVICON_PNG);
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // 画像の数
header.writeUInt8(32, 6); // 幅
header.writeUInt8(32, 7); // 高さ
header.writeUInt8(0, 8); // パレットなし
header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10); // color planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18); // データの位置
await writeFile("app/favicon.ico", Buffer.concat([header, png]));
console.log("wrote app/favicon.ico");
