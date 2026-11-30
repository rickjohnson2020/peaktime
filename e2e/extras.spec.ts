import { expect, test, type Page } from "@playwright/test";

import { waitForHydration } from "./helpers/fakes";

// Phase 1.4: チャイム・通知・Wake Lock・全画面・ショートカット

/** 時間・音・通知・Wake Lock を記録用の偽物に差し替える（ページを開く前に呼ぶ） */
async function installFakes(
  page: Page,
  settings: Record<string, unknown> = {},
  { hidden = false }: { hidden?: boolean } = {},
) {
  await page.clock.install();
  await page.addInitScript(({ stored, hidden }) => {
    const w = window as unknown as Record<string, unknown>;
    w.__oscillators = 0;
    w.__notifications = [];
    w.__wakeLock = { requested: 0, released: 0 };

    localStorage.setItem("peaktime.settings.v1", JSON.stringify(stored));

    // チャイム: 鳴らした音の数を数える
    class FakeAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        (w.__oscillators as number)++;
        return { frequency: {}, connect: (n: unknown) => n, start() {}, stop() {} };
      }
      createGain() {
        const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
        return { gain: param, connect: (n: unknown) => n };
      }
    }
    w.AudioContext = FakeAudioContext;

    // 通知: 許可済みとし、出した通知を記録する
    class FakeNotification {
      static permission = "granted";
      static requestPermission() {
        return Promise.resolve("granted");
      }
      constructor(title: string, options: { body: string }) {
        (w.__notifications as unknown[]).push({ title, body: options.body });
      }
    }
    w.Notification = FakeNotification;

    // タブが隠れている状態にする（通知はタブが隠れているときだけ出す）。
    // Wake Lock は隠れているときは取らないので、通知のテストだけで使う
    if (hidden) Object.defineProperty(document, "visibilityState", { get: () => "hidden" });

    // Wake Lock: 取得と解除の回数を数える
    const lock = w.__wakeLock as { requested: number; released: number };
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: () => {
          lock.requested++;
          const sentinel = {
            released: false,
            release: () => {
              sentinel.released = true;
              lock.released++;
              return Promise.resolve();
            },
          };
          return Promise.resolve(sentinel);
        },
      },
    });
  }, { stored: settings, hidden });
}

const counter = (page: Page, name: string) =>
  page.evaluate((n) => (window as unknown as Record<string, unknown>)[n], name);

test("時間切れでチャイムと通知が出る。手動のスキップでは出ない", async ({ page }) => {
  await installFakes(page, { notifications: true }, { hidden: true });
  await page.goto("/");

  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.fastForward("25:01");

  await expect(page.getByRole("main").getByText("Short cooldown", { exact: true })).toBeVisible();
  await expect.poll(() => counter(page, "__oscillators")).toBe(3); // 3音のチャイム
  await expect
    .poll(() => counter(page, "__notifications"))
    .toEqual([{ title: "Short cooldown", body: "5 min" }]);

  // 手動のスキップでは鳴らさない
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("main").getByText("Set 2 of 4")).toBeVisible();
  await page.clock.fastForward(1000);
  expect(await counter(page, "__oscillators")).toBe(3);
  expect(await counter(page, "__notifications")).toHaveLength(1);

  // 休憩明けの通知には、セット数が入る
  await page.getByRole("button", { name: "Skip" }).click(); // short
  await page.clock.fastForward("05:01"); // → work, Set 3 of 4
  await expect.poll(() => counter(page, "__notifications")).toContainEqual({
    title: "Back to focus",
    body: "Set 3 of 4 · 25 min",
  });
});

test("チャイムをオフにすると鳴らない", async ({ page }) => {
  await installFakes(page, { chime: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.fastForward("25:01");
  await expect(page.getByRole("main").getByText("Short cooldown", { exact: true })).toBeVisible();
  expect(await counter(page, "__oscillators")).toBe(0);
});

test("ショートカット: Space / N / R（入力中とボタン上の Space では二重に反応しない）", async ({ page }) => {
  await installFakes(page);
  await page.goto("/");
  await waitForHydration(page); // ショートカットが登録される前に押さない
  const main = page.getByRole("main");

  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  await page.keyboard.press("n");
  await expect(main.getByText("Short cooldown", { exact: true })).toBeVisible();

  await page.keyboard.press("r");
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  await expect(main.getByText("05:00")).toBeVisible();

  // Start ボタンにフォーカスして Space → 1回だけ切り替わる（開始したまま）
  await page.getByRole("button", { name: "Start" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  // 設定の選択肢を操作中は N で進まない
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Music during cooldowns").focus();
  await page.keyboard.press("n");
  await expect(main.getByText("Short cooldown", { exact: true })).toBeVisible();
});

test("動作中だけ Wake Lock を取り、一時停止で解除する", async ({ page }) => {
  await installFakes(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await expect.poll(() => counter(page, "__wakeLock")).toEqual({ requested: 1, released: 0 });
  await page.getByRole("button", { name: "Pause" }).click();
  await expect.poll(() => counter(page, "__wakeLock")).toEqual({ requested: 1, released: 1 });
});

test("背景は動作中もビートに合わせて動かない（ちらつかない）", async ({ page }) => {
  await installFakes(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(page.locator(".background-glow")).toHaveCSS("animation-name", "none");
});

test("タブを見ているときは通知を出さない（チャイムだけ鳴る）", async ({ page }) => {
  await installFakes(page, { notifications: true });
  await page.goto("/");
  await page.getByRole("button", { name: "Start" }).click();
  await page.clock.fastForward("25:01");
  await expect.poll(() => counter(page, "__oscillators")).toBe(3);
  expect(await counter(page, "__notifications")).toEqual([]);
});

test("F キーとツールバーのボタンで全画面を切り替える", async ({ page }) => {
  await page.goto("/");
  const supported = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!supported, "このブラウザは全画面に対応していない");

  await page.keyboard.press("f");
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(page.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();

  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
  await expect(page.getByRole("button", { name: "Fullscreen" })).toBeVisible();
});
