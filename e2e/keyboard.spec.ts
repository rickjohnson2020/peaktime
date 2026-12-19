import { expect, test } from "@playwright/test";

import { fakeTrack, installMusicFakes, waitForHydration, ytCalls } from "./helpers/fakes";

// Phase 5.4: キーボードだけで操作できる。Tab で全部の操作に届き、フォーカスの枠が見え、Enter で始められる。

type Focused = { label: string; outline: string; shadow: string; tag: string };

async function tabThrough(page: import("@playwright/test").Page, count: number): Promise<Focused[]> {
  const seen: Focused[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    seen.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        // バッジは、ボタンではなく中の見える枠（pill）に枠を付けている
        const styled = (el.querySelector(".bpm-badge-pill") as HTMLElement | null) ?? el;
        const cs = getComputedStyle(styled);
        return {
          label: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40),
          outline: `${cs.outlineStyle} ${cs.outlineWidth}`,
          shadow: cs.boxShadow,
          tag: el.tagName,
        };
      }),
    );
  }
  return seen;
}

test("Tab で操作に順に届き、どれもフォーカスの枠が見える", async ({ page }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  await waitForHydration(page);
  // 同意の一文のリンク（YouTube の利用規約・プライバシーポリシー）も通るので、ツールバーまで16回
  const seen = await tabThrough(page, 16);
  const labels = seen.map((s) => s.label);
  for (const expected of ["Focus", "128 BPM", "Reset", "Start", "Skip", "Warm-up", "Peak", "Build-up", "Timer", "Music", "Settings"]) {
    expect(labels.some((l) => l.startsWith(expected)), `${expected} に届く: ${labels.join(" | ")}`).toBe(true);
  }
  // iframe（YouTube のプレーヤーの中）と、一周してページに戻ったとき（BODY）は除く
  for (const s of seen.filter((x) => x.tag !== "IFRAME" && x.tag !== "BODY")) {
    const visible = !s.outline.startsWith("none") && !s.outline.endsWith(" 0px");
    expect(visible || s.shadow !== "none", `${s.label} のフォーカスの枠: ${s.outline} / ${s.shadow}`).toBe(true);
  }
});

test("キーボードだけで、クイックスタートを選んで始め、パネルを開いて閉じられる", async ({ page }) => {
  await installMusicFakes(page, () => [fakeTrack(1)]);
  await page.goto("/");
  await waitForHydration(page);
  // Peak まで Tab で進めて Enter
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => document.activeElement?.textContent ?? "");
    if (label.startsWith("Peak")) break;
  }
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(async () => (await ytCalls(page)).filter((c) => c.type === "load")).toHaveLength(1);

  // Space（ボタン以外にフォーカスがあるとき）で一時停止
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();

  // 時間のボタンから Timer パネルを開き、Escape で閉じる
  await page.getByRole("button", { name: /Timer settings$/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Timer", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Timer", exact: true })).toBeHidden();
});
