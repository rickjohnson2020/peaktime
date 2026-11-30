"use client";

import { useCallback, useEffect, useReducer, useState } from "react";

import {
  applyConfig,
  createTimer,
  pause,
  reset,
  skip,
  start,
  tick,
  type TimerConfig,
  type TimerState,
} from "./timer";

// lib/timer.ts の純粋関数を React の状態につなぐだけの薄いフック。
// 現在時刻と設定は呼び出し側で決め、アクションに入れて渡す。
// こうしておくと reducer は純粋なままになる（Strict Mode で2回呼ばれても安全）。

/** 動作中に終了をチェックする間隔。表示の更新とは別（表示は useNow で行う） */
const TICK_INTERVAL_MS = 250;

type Action =
  | { type: "toggle"; now: number }
  | { type: "reset"; config: TimerConfig }
  | { type: "skip"; config: TimerConfig; now: number }
  | { type: "tick"; config: TimerConfig; now: number }
  | { type: "config"; config: TimerConfig };

function reducer(state: TimerState, action: Action): TimerState {
  switch (action.type) {
    case "toggle":
      return state.status === "running" ? pause(state, action.now) : start(state, action.now);
    case "reset":
      return reset(state, action.config);
    case "skip":
      return skip(state, action.config, action.now);
    case "tick":
      return tick(state, action.config, action.now).state;
    case "config":
      return applyConfig(state, action.config);
  }
}

/** config は useMemo などで、内容が変わったときだけ新しいオブジェクトにして渡す */
export function useTimer(config: TimerConfig) {
  const [state, dispatch] = useReducer(reducer, config, createTimer);

  // 設定が変わったら状態を合わせる（React の「props の変化に合わせて state を調整する」パターン。
  // effect で行うと、古い設定で1回描画されてしまう）
  const [appliedConfig, setAppliedConfig] = useState(config);
  if (appliedConfig !== config) {
    setAppliedConfig(config);
    dispatch({ type: "config", config });
  }

  // 動作中だけ、終了時刻を過ぎたかを定期的にチェックする。
  // バックグラウンドのタブではインターバルが間引かれるので、復帰したときにもチェックする。
  useEffect(() => {
    if (state.status !== "running") return;
    const check = () => dispatch({ type: "tick", config, now: Date.now() });
    const id = setInterval(check, TICK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [state.status, config]);

  return {
    state,
    toggle: useCallback(() => dispatch({ type: "toggle", now: Date.now() }), []),
    reset: useCallback(() => dispatch({ type: "reset", config }), [config]),
    skip: useCallback(() => dispatch({ type: "skip", config, now: Date.now() }), [config]),
  };
}
