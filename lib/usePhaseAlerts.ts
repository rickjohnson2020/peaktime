"use client";

import { useEffect, useRef } from "react";

import { playChime } from "./chime";
import { copy } from "./copy";
import { showNotification } from "./notifications";
import type { Settings } from "./settings";
import type { PhaseTransition, TimerState } from "./timer";

// 時間切れでフェーズが切り替わったときに、チャイムと通知を出す（手動のスキップでは出さない）。
// useTimer の transitionCount が増えたときだけ反応する。設定が変わっただけでは鳴らない。

export function usePhaseAlerts(input: {
  transitionCount: number;
  lastTransition: PhaseTransition | null;
  timer: TimerState;
  settings: Settings;
}): void {
  const { transitionCount, lastTransition, timer, settings } = input;
  const handled = useRef(transitionCount);

  useEffect(() => {
    if (transitionCount === handled.current || lastTransition === null) return;
    handled.current = transitionCount;

    if (settings.chime) playChime();

    // タブを見ているときはチャイムと画面で十分なので、隠れているときだけ通知する
    if (settings.notifications && document.visibilityState !== "visible") {
      const to = lastTransition.to;
      const minutes = Math.round(timer.durationMs / 60_000);
      const setLabel = to === "work" ? copy.setProgress(timer.round, settings.rounds) : null;
      showNotification(copy.notification.title[to], copy.notification.body(minutes, setLabel), {
        silent: settings.chime,
      });
    }
  }, [transitionCount, lastTransition, timer, settings]);
}
