// 画面に出す文言（英語）はすべてここにまとめ、コンポーネントに直書きしない。
// 用語は CLAUDE.md の「画面上の用語」（Set / Cooldown / Warm-up / Peak / Build-up）に合わせる。

import type { BreakMode } from "./settings";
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

  /** プレーヤーのカード */
  player: {
    label: "Music player",
    empty: "Press Start to play a mix",
  },

  /** 下部のツールバー */
  toolbar: {
    label: "Panels",
    timer: "Timer",
    settings: "Settings",
    fullscreen: "Fullscreen",
    exitFullscreen: "Exit fullscreen",
    fullscreenHint: "Fullscreen (F)",
  },

  /** フェーズが時間切れで切り替わったときのブラウザ通知 */
  notification: {
    title: {
      work: "Back to focus",
      short: "Short cooldown",
      long: "Long cooldown",
    } satisfies Record<Phase, string>,
    body: (minutes: number, setLabel: string | null) =>
      setLabel ? `${setLabel} · ${minutes} min` : `${minutes} min`,
  },

  timerPanel: {
    title: "Timer",
    presets: "Presets",
    /** プリセットのボタン（例: "25 / 5"） */
    preset: (workMin: number, shortMin: number) => `${workMin} / ${shortMin}`,
    presetLabel: (workMin: number, shortMin: number, longMin: number) =>
      `${workMin} minute focus, ${shortMin} minute short cooldown, ${longMin} minute long cooldown`,
    workMin: "Focus",
    shortMin: "Short cooldown",
    longMin: "Long cooldown",
    rounds: "Sets before long cooldown",
    autoAdvance: "Auto-start next phase",
    minutes: (n: number) => `${n} min`,
    decrease: (label: string) => `Decrease ${label}`,
    increase: (label: string) => `Increase ${label}`,
  },

  settingsPanel: {
    title: "Settings",
    breakMode: "Music during cooldowns",
    breakModes: {
      pause: "Pause",
      quiet: "Lower volume",
      slower: "Switch to a slower mix",
    } satisfies Record<BreakMode, string>,
    volume: "Volume",
    chime: "Chime on phase change",
    notifications: "Browser notifications",
    notificationsDenied: "Notifications are blocked. Allow them in your browser's site settings.",
    notificationsUnsupported: "This browser doesn't support notifications.",
    shortcuts: "Shortcuts: Space start/pause · N skip · R reset · F fullscreen",
  },
} as const;
