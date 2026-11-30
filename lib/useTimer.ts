"use client";

import { useCallback, useEffect, useReducer } from "react";

import {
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
// 現在時刻は呼び出し側（イベントハンドラやインターバル）で読み、アクションに入れて渡す。
// こうしておくと reducer は純粋なままになる（Strict Mode で2回呼ばれても安全）。

/** 動作中に終了をチェックする間隔。表示の更新とは別（表示は useNow で行う） */
const TICK_INTERVAL_MS = 250;

type Action =
  | { type: "toggle"; now: number }
  | { type: "reset" }
  | { type: "skip"; now: number }
  | { type: "tick"; now: number };

function reducer(config: TimerConfig) {
  return (state: TimerState, action: Action): TimerState => {
    switch (action.type) {
      case "toggle":
        return state.status === "running" ? pause(state, action.now) : start(state, action.now);
      case "reset":
        return reset(state, config);
      case "skip":
        return skip(state, config, action.now);
      case "tick":
        return tick(state, config, action.now).state;
    }
  };
}

export function useTimer(config: TimerConfig) {
  const [state, dispatch] = useReducer(reducer(config), config, createTimer);

  // 動作中だけ、終了時刻を過ぎたかを定期的にチェックする。
  // バックグラウンドのタブではインターバルが間引かれるので、復帰したときにもチェックする。
  useEffect(() => {
    if (state.status !== "running") return;
    const check = () => dispatch({ type: "tick", now: Date.now() });
    const id = setInterval(check, TICK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [state.status]);

  return {
    state,
    toggle: useCallback(() => dispatch({ type: "toggle", now: Date.now() }), []),
    reset: useCallback(() => dispatch({ type: "reset" }), []),
    skip: useCallback(() => dispatch({ type: "skip", now: Date.now() }), []),
  };
}
