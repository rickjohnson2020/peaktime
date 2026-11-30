"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

import { clampVolume, fadeVolumeAt } from "@/lib/fade";
import { loadYouTubeIframeApi } from "@/lib/youtubeIframeApi";

// YouTube IFrame Player API を包む（CLAUDE.md「再生」）。親は ref から load / play / pause / setVolume / fadeTo を呼ぶ。
// - プレーヤーを隠さない・広告を消さない（YouTube の規約）。見た目の置き場所は親（PlayerCard）が決める。
// - 準備ができる前に呼ばれた操作は、準備ができたときに実行する。

export type YouTubePlayerHandle = {
  /** 動画を読み込む。autoplay なら読み込んだらすぐ再生する（最初の再生にはユーザー操作が必要） */
  load: (videoId: string, options?: { startSeconds?: number; autoplay?: boolean }) => void;
  play: () => void;
  pause: () => void;
  /** 0〜100 */
  setVolume: (volume: number) => void;
  /** 今の音量から volume まで、ms ミリ秒かけて変える。新しいフェードを始めると、前のフェードはそこで終わる */
  fadeTo: (volume: number, ms: number) => Promise<void>;
};

export type PlayerState = "unstarted" | "playing" | "paused" | "buffering" | "ended" | "cued";

type Props = {
  ref?: Ref<YouTubePlayerHandle>;
  /** 最初の音量（0〜100） */
  initialVolume: number;
  onReady?: () => void;
  onStateChange?: (state: PlayerState) => void;
  /** YouTube のエラーコード（100: 見つからない、101/150: 埋め込み不可 など） */
  onError?: (code: number) => void;
};

/** フェード中に音量を変える間隔 */
const FADE_STEP_MS = 50;

function toPlayerState(code: number): PlayerState {
  switch (code) {
    case 1:
      return "playing";
    case 2:
      return "paused";
    case 3:
      return "buffering";
    case 0:
      return "ended";
    case 5:
      return "cued";
    default:
      return "unstarted";
  }
}

export function YouTubePlayer({ ref, initialVolume, onReady, onStateChange, onError }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const readyRef = useRef(false);
  /** 準備ができる前に呼ばれた操作 */
  const pendingRef = useRef<((player: YT.Player) => void)[]>([]);
  const volumeRef = useRef(clampVolume(initialVolume));
  const fadeRef = useRef<{ timer: ReturnType<typeof setInterval>; done: () => void } | null>(null);

  // コールバックは最新のものを使う（変わるたびにプレーヤーを作り直さない）
  const callbacks = useRef({ onReady, onStateChange, onError });
  useEffect(() => {
    callbacks.current = { onReady, onStateChange, onError };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;

    // YT.Player は渡した要素を iframe に置き換えるので、毎回新しい要素を作って渡す
    // （開発時の Strict Mode で、マウントが2回行われても壊れないように）
    const target = document.createElement("div");
    container.appendChild(target);

    loadYouTubeIframeApi()
      .then((YTApi) => {
        if (cancelled) return;
        playerRef.current = new YTApi.Player(target, {
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, rel: 0 },
          events: {
            onReady: (event) => {
              readyRef.current = true;
              event.target.setVolume(volumeRef.current);
              for (const run of pendingRef.current.splice(0)) run(event.target);
              callbacks.current.onReady?.();
            },
            onStateChange: (event) => callbacks.current.onStateChange?.(toPlayerState(event.data)),
            onError: (event) => callbacks.current.onError?.(Number(event.data)),
          },
        });
      })
      .catch(() => callbacks.current.onError?.(-1));

    return () => {
      cancelled = true;
      if (fadeRef.current) {
        clearInterval(fadeRef.current.timer);
        fadeRef.current.done();
        fadeRef.current = null;
      }
      readyRef.current = false;
      pendingRef.current = [];
      try {
        playerRef.current?.destroy();
      } catch {
        // すでに消えている
      }
      playerRef.current = null;
      container.replaceChildren();
    };
  }, []);

  useImperativeHandle(ref, () => {
    /** 準備ができていればすぐ、まだなら準備ができたときに実行する */
    const withPlayer = (run: (player: YT.Player) => void) => {
      if (readyRef.current && playerRef.current) run(playerRef.current);
      else pendingRef.current.push(run);
    };

    const applyVolume = (volume: number) => {
      volumeRef.current = clampVolume(volume);
      withPlayer((p) => p.setVolume(volumeRef.current));
    };

    const stopFade = () => {
      if (!fadeRef.current) return;
      clearInterval(fadeRef.current.timer);
      fadeRef.current.done();
      fadeRef.current = null;
    };

    return {
      load(videoId, options = {}) {
        const start = Math.max(0, Math.floor(options.startSeconds ?? 0));
        withPlayer((p) =>
          options.autoplay ? p.loadVideoById(videoId, start) : p.cueVideoById(videoId, start),
        );
      },
      play: () => withPlayer((p) => p.playVideo()),
      pause: () => withPlayer((p) => p.pauseVideo()),
      setVolume(volume) {
        stopFade();
        applyVolume(volume);
      },
      fadeTo(volume, ms) {
        stopFade();
        const from = volumeRef.current;
        const to = clampVolume(volume);
        if (ms <= 0 || from === to) {
          applyVolume(to);
          return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
          const startedAt = performance.now();
          const timer = setInterval(() => {
            const elapsed = performance.now() - startedAt;
            applyVolume(fadeVolumeAt(from, to, ms, elapsed));
            if (elapsed >= ms) stopFade();
          }, FADE_STEP_MS);
          fadeRef.current = { timer, done: resolve };
        });
      },
    };
  }, []);

  return <div ref={containerRef} className="size-full [&>iframe]:size-full" />;
}
