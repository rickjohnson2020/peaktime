// 画面に出す文言（英語）はすべてここにまとめ、コンポーネントに直書きしない。
// 用語は CLAUDE.md の「画面上の用語」（Set / Cooldown / Warm-up / Peak / Build-up）に合わせる。

import type { Phase } from "./timer";

export const copy = {
  appName: "Peaktime",
  description: "Peaktime — a Pomodoro-style focus timer with DJ mixes at your BPM.",

  /** タイマーの上に出すフェーズ名 */
  phase: {
    work: "Focus",
    short: "Short cooldown",
    long: "Long cooldown",
  } satisfies Record<Phase, string>,

  /** 作業セッションの進み具合（例: "Set 2 of 4"） */
  setProgress: (round: number, rounds: number) => `Set ${round} of ${rounds}`,

  controls: {
    start: "Start",
    pause: "Pause",
    resume: "Resume",
    reset: "Reset",
    skip: "Skip",
    /** ホバー時のヒント（ショートカットキー付き） */
    resetHint: "Reset (R)",
    skipHint: "Skip (N)",
  },

  /** タブのタイトル（例: "24:13 · Focus · Peaktime"） */
  documentTitle: (time: string, phaseLabel: string) => `${time} · ${phaseLabel} · Peaktime`,

  /** スクリーンリーダー向けの残り時間（1分に1回だけ読み上げる） */
  remainingAnnouncement: (minutes: number) =>
    minutes === 1 ? "1 minute remaining" : `${minutes} minutes remaining`,
} as const;
