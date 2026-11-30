import { expect, type Page } from "@playwright/test";

// E2E 用の偽物: YouTube の IFrame API と、曲取得 API（/api/tracks）。
// ネットワークに依存せず、プレーヤーへの呼び出しを window.__yt に記録する。

export const FAKE_IFRAME_API = `
  window.__yt = { created: [], calls: [], volumes: [], player: null, events: null };
  window.YT = {
    Player: class {
      constructor(el, opts) {
        window.__yt.created.push(opts.playerVars);
        window.__yt.player = this;
        window.__yt.events = opts.events;
        const iframe = document.createElement("iframe");
        iframe.title = "fake player";
        el.replaceWith(iframe);
        setTimeout(() => opts.events.onReady({ target: this }), 0);
      }
      setVolume(v) { window.__yt.volumes.push(v); }
      loadVideoById(id, start) { window.__yt.calls.push({ type: "load", id, start }); }
      cueVideoById(id, start) { window.__yt.calls.push({ type: "cue", id, start }); }
      playVideo() { window.__yt.calls.push({ type: "play" }); }
      pauseVideo() { window.__yt.calls.push({ type: "pause" }); }
      destroy() {}
    },
  };
  window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
`;

/** /api/tracks が返す曲の形 */
export type FakeTrack = {
  youtube_id: string;
  title: string;
  channel_title: string;
  duration_sec: number;
  bpm: number;
  bpm_min: number;
  bpm_max: number;
  genre: string;
  is_staff_pick: boolean;
};

export function fakeTrack(n: number, overrides: Partial<FakeTrack> = {}): FakeTrack {
  return {
    youtube_id: `vid${String(n).padStart(8, "0")}`,
    title: `Mix number ${n}`,
    channel_title: "Channel",
    duration_sec: 3600,
    bpm: 128,
    bpm_min: 128,
    bpm_max: 128,
    genre: "techno",
    is_staff_pick: false,
    ...overrides,
  };
}

/** YouTube と /api/tracks を偽物に差し替える。tracksFor(bpm, genre) で返す曲を決める。リクエストは requests に記録する */
export async function installMusicFakes(
  page: Page,
  tracksFor: (bpm: number, genre: string) => FakeTrack[],
) {
  const requests: string[] = [];
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_IFRAME_API }),
  );
  await page.route("**/api/tracks?*", (route) => {
    const url = new URL(route.request().url());
    requests.push(url.search);
    const tracks = tracksFor(Number(url.searchParams.get("bpm")), url.searchParams.get("genre") ?? "");
    return route.fulfill({ json: { tracks, widenedTo: tracks.length ? 4 : null } });
  });
  return { requests };
}

export type YtCall = { type: string; id?: string; start?: number };

export const ytCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __yt: { calls: YtCall[] } }).__yt.calls);

/** 偽物のプレーヤーから、状態の変化（0: 終了）やエラーを起こす */
export const fireYt = (page: Page, kind: "ended" | "error") =>
  page.evaluate((k) => {
    const yt = (window as unknown as {
      __yt: { player: unknown; events: { onStateChange: (e: object) => void; onError: (e: object) => void } };
    }).__yt;
    if (k === "ended") yt.events.onStateChange({ target: yt.player, data: 0 });
    else yt.events.onError({ target: yt.player, data: 150 });
  }, kind);

/**
 * ブラウザ側の準備（ハイドレーション）が終わるまで待つ。ヘッダーの時計は、準備ができてから
 * "--:--" が実際の時刻に変わるので、それを目印にする（キー操作のショートカットなどは、準備の前だと届かない）。
 */
export async function waitForHydration(page: Page) {
  await expect(page.locator(".header-clock")).not.toHaveText("--:--");
}
