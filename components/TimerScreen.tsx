"use client";

import { useEffect } from "react";

import { copy } from "@/lib/copy";
import { formatRemaining, remainingFraction, remainingMinutes } from "@/lib/format";
import { DEFAULT_TIMER_CONFIG, phaseDurationMs, remainingMs } from "@/lib/timer";
import { useNow } from "@/lib/useNow";
import { useTimer } from "@/lib/useTimer";

import { BeatBackground } from "./BeatBackground";
import { HeaderClock } from "./HeaderClock";
import { ProgressRing } from "./ProgressRing";
import { Timer } from "./Timer";

// タイマー画面全体。状態は useTimer に任せ、ここは組み立てと表示だけを行う。

/** 動作中の表示の更新間隔 */
const RENDER_INTERVAL_MS = 250;

export function TimerScreen() {
  const config = DEFAULT_TIMER_CONFIG;
  const { state, toggle, reset, skip } = useTimer(config);
  const now = useNow(RENDER_INTERVAL_MS);

  // サーバー描画中（now が null）は、止まっている状態と同じ表示にする
  const left = now === null ? state.remainingMs : remainingMs(state, now);
  const duration = phaseDurationMs(config, state.phase);
  const time = formatRemaining(left);
  const phaseLabel = copy.phase[state.phase];

  // タブのタイトルに残り時間を出す
  useEffect(() => {
    document.title = copy.documentTitle(time, phaseLabel);
  }, [time, phaseLabel]);

  const startLabel =
    state.status === "running"
      ? copy.controls.pause
      : state.status === "paused"
        ? copy.controls.resume
        : copy.controls.start;

  return (
    // data-phase で、休憩中はアクセント色がピーチに変わる（globals.css を参照）
    <div data-phase={state.phase} className="relative h-dvh overflow-hidden">
      <BeatBackground />
      <main className="relative grid h-full grid-rows-[auto_1fr] px-[max(4vw,16px)] pt-5">
        <header className="flex items-baseline justify-between font-light tracking-[0.02em] text-dim">
          <HeaderClock />
        </header>

        {/* pb-[76px]: 下部のツールバー（Phase 1.3）の高さ分。リングの位置をプロトタイプと揃えておく */}
        <section className="grid content-center place-items-center gap-2.5 pb-[76px]">
          <h1 className="sr-only">{copy.appName}</h1>
          <ProgressRing fraction={remainingFraction(left, duration)}>
            <Timer phase={state.phase} remainingMs={left} round={state.round} rounds={config.rounds} />
          </ProgressRing>

          <div className="mt-2 flex justify-center gap-3">
            <button
              type="button"
              className="control"
              onClick={reset}
              title={copy.controls.resetHint}
              aria-label={copy.controls.reset}
            >
              <span aria-hidden="true">{"↺"}</span>
            </button>
            <button type="button" className="control control-primary" onClick={toggle}>
              {startLabel}
            </button>
            <button
              type="button"
              className="control"
              onClick={skip}
              title={copy.controls.skipHint}
              aria-label={copy.controls.skip}
            >
              {/* U+FE0E: 絵文字ではなく文字として表示させる */}
              <span aria-hidden="true">{"⏭︎"}</span>
            </button>
          </div>

          {/* スクリーンリーダー向け: 残り時間は1分に1回だけ、控えめに伝える */}
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {state.status === "running"
              ? `${phaseLabel}. ${copy.remainingAnnouncement(remainingMinutes(left))}`
              : ""}
          </p>
        </section>
      </main>
    </div>
  );
}
