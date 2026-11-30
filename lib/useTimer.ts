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
  type PhaseTransition,
  type TimerConfig,
  type TimerState,
} from "./timer";

// lib/timer.ts の純粋関数を React の状態につなぐだけの薄いフック。
// 現在時刻と設定は呼び出し側で決め、アクションに入れて渡す。
// こうしておくと reducer は純粋なままになる（Strict Mode で2回呼ばれても安全）。
//
// 時間切れによるフェーズの切り替わり（チャイム・通知のきっかけ）は、reducer では副作用を起こせないので、
// 「最後の切り替わり」と「切り替わりの回数」として状態に残す。呼び出し側は回数の変化を見て反応する。

/** 動作中に終了をチェックする間隔。表示の更新とは別（表示は useNow で行う） */
const TICK_INTERVAL_MS = 250;

type Action =
  | { type: "toggle"; now: number }
  | { type: "startWith"; config: TimerConfig; now: number }
  | { type: "reset"; config: TimerConfig }
  | { type: "skip"; config: TimerConfig; now: number }
  | { type: "tick"; config: TimerConfig; now: number }
  | { type: "config"; config: TimerConfig };

type HookState = {
  timer: TimerState;
  /** 時間切れによる切り替わりの回数（手動のスキップは数えない） */
  transitionCount: number;
  /** 最後の切り替わり。スリープ明けにまとめて進んだときも、最後の1件だけを残す */
  lastTransition: PhaseTransition | null;
};

function withTimer(state: HookState, timer: TimerState): HookState {
  return timer === state.timer ? state : { ...state, timer };
}

/** テスト用に export する */
export function timerReducer(state: HookState, action: Action): HookState {
  switch (action.type) {
    case "toggle":
      return withTimer(
        state,
        state.timer.status === "running" ? pause(state.timer, action.now) : start(state.timer, action.now),
      );
    case "startWith":
      // クイックスタート: 新しい設定で最初の作業から始める（設定の反映を待たずに、同じ操作の中で始める）
      return withTimer(state, start(createTimer(action.config), action.now));
    case "reset":
      return withTimer(state, reset(state.timer, action.config));
    case "skip":
      return withTimer(state, skip(state.timer, action.config, action.now));
    case "config":
      return withTimer(state, applyConfig(state.timer, action.config));
    case "tick": {
      const result = tick(state.timer, action.config, action.now);
      if (result.transitions.length === 0) return withTimer(state, result.state);
      return {
        timer: result.state,
        transitionCount: state.transitionCount + 1,
        lastTransition: result.transitions[result.transitions.length - 1],
      };
    }
  }
}

export function initTimerState(config: TimerConfig): HookState {
  return { timer: createTimer(config), transitionCount: 0, lastTransition: null };
}

/** config は useMemo などで、内容が変わったときだけ新しいオブジェクトにして渡す */
export function useTimer(config: TimerConfig) {
  const [state, dispatch] = useReducer(timerReducer, config, initTimerState);

  // 設定が変わったら状態を合わせる（React の「props の変化に合わせて state を調整する」パターン。
  // effect で行うと、古い設定で1回描画されてしまう）
  const [appliedConfig, setAppliedConfig] = useState(config);
  if (appliedConfig !== config) {
    setAppliedConfig(config);
    dispatch({ type: "config", config });
  }

  // 動作中だけ、終了時刻を過ぎたかを定期的にチェックする。
  // バックグラウンドのタブではインターバルが間引かれるので、復帰したときにもチェックする。
  const status = state.timer.status;
  useEffect(() => {
    if (status !== "running") return;
    const check = () => dispatch({ type: "tick", config, now: Date.now() });
    const id = setInterval(check, TICK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [status, config]);

  return {
    state: state.timer,
    transitionCount: state.transitionCount,
    lastTransition: state.lastTransition,
    toggle: useCallback(() => dispatch({ type: "toggle", now: Date.now() }), []),
    /** 渡した設定で、最初の作業から始める（クイックスタート） */
    startWith: useCallback((next: TimerConfig) => dispatch({ type: "startWith", config: next, now: Date.now() }), []),
    reset: useCallback(() => dispatch({ type: "reset", config }), [config]),
    skip: useCallback(() => dispatch({ type: "skip", config, now: Date.now() }), [config]),
  };
}
