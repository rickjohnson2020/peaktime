// 画面に出す文言（英語）はすべてここにまとめ、コンポーネントに直書きしない。
// 用語は CLAUDE.md の「画面上の用語」（Set / Cooldown / Warm-up / Peak / Build-up）に合わせる。

import type { Genre } from "./database.types";
import { about, CONTACT_EMAIL, LAST_UPDATED, LINKS, privacy, terms } from "./legalCopy";
import type { QuickStartPreset } from "./quickStart";
import type { BreakMode } from "./settings";
import type { Phase } from "./timer";

const genreLabels = {
  techno: "Techno",
  "hard-techno": "Hard techno",
  house: "House",
  "tech-house": "Tech house",
  trance: "Trance",
  "drum-and-bass": "Drum & bass",
} satisfies Record<Genre, string>;

const quickStartNames = {
  "warm-up": "Warm-up",
  peak: "Peak",
  "build-up": "Build-up",
} satisfies Record<QuickStartPreset["id"], string>;

/** クイックスタートの BPM の部分（Build-up なら「124→140」） */
const quickStartTempo = (p: QuickStartPreset) => (p.ramp ? `${p.ramp.startBpm}→${p.ramp.endBpm}` : String(p.bpm));

/** Build-up のステージ名: 最初が Warm-up、最後が Peak、その間は Build-up（CLAUDE.md「画面上の用語」） */
const rampStageName = (index: number, count: number) =>
  index === 0 ? "Warm-up" : index === count - 1 ? "Peak" : "Build-up";

export const copy = {
  appName: "Peaktime",
  description: "Peaktime — a Pomodoro-style focus timer with DJ mixes at your BPM.",

  /** タイマーの上に出すフェーズ名 */
  phase: {
    work: "Focus",
    short: "Short cooldown",
    long: "Long cooldown",
  } satisfies Record<Phase, string>,

  /**
   * Build-up の作業中は、フェーズ名（Focus）の代わりに今のステージ名を出す（例: "Peak"）。
   * ステージ名が出るのは作業中だけで、色も作業中のものなので、"Focus" を重ねない
   */
  rampStage: rampStageName,
  /** 読み上げ用のフェーズ名。読み上げでは作業中か休憩中かがいちばん大事なので、Focus を残す（例: "Focus, Peak"） */
  spokenPhase: (phase: string, stage: { index: number; count: number } | null) =>
    stage ? `${phase}, ${rampStageName(stage.index, stage.count)}` : phase,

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

  /** ジャンルの表示名 */
  genre: genreLabels,

  /** クイックスタート（最初に始めるまで、Start ボタンの下に出す） */
  quickStart: {
    label: "Quick start",
    name: quickStartNames,
    /** 「128 · House」（狭い画面ではこれだけを出す） */
    tempo: (p: QuickStartPreset) => `${quickStartTempo(p)} · ${genreLabels[p.genre]}`,
    /** 「 · 25/5」 */
    timer: (p: QuickStartPreset) => ` · ${p.workMin}/${p.shortMin}`,
    /**
     * 始める前に出す同意の一文（YouTube API の規約 III.A.1 / III.A.2: YouTube 利用規約への同意と、
     * 機能を使う前にプライバシーポリシーに同意してもらう）。リンクの文字は別に持つ
     */
    consentBefore: "By starting, you agree to the",
    consentYouTubeTerms: "YouTube Terms of Service",
    consentAnd: "and our",
    consentPrivacy: "Privacy Policy",
    /** 読み上げ用に添える時間（見えている「· 25/5」の代わり。狭い画面では見えていないため） */
    spokenTimer: (p: QuickStartPreset) => `, ${p.workMin} minute focus, ${p.shortMin} minute cooldown`,
  },

  /** リングの中の BPM のバッジ（例: "150 BPM · Hard techno"） */
  bpmBadge: (bpm: number, genreLabel: string) => `${bpm} BPM · ${genreLabel}`,
  bpmBadgeHint: "Change BPM and genre",
  /** リングの中の時間（押すと Timer パネルが開く）。時間を名前に含めると毎秒読み上げられるので、固定の名前にする */
  /** 時間のボタンの名前の末尾に添える（例: "Focus 25:00 Set 1 of 4, Timer settings"） */
  timerButton: ", Timer settings",

  /** プレーヤーのカード */
  player: {
    label: "Music player",
    empty: "Press Start to play a mix",
    loading: "Finding mixes…",
    noMixes: "No mixes for this BPM and genre yet. Try another BPM.",
    loadFailed: "Couldn't load mixes. Check your connection.",
    playbackFailed: "Couldn't play these mixes. Try Next mix or another BPM.",
    nowPlaying: (title: string) => `♪ ${title}`,
    /** 曲の BPM が Peaktime の付けた値で、YouTube のデータではないことの説明（YouTube API の規約 III.E.4.h） */
    mixBpmNote: "BPM by Peaktime, not from YouTube",
    /** 流している曲の BPM（範囲なら「147–155 BPM」） */
    mixBpm: (min: number, max: number) => (min === max ? `${min} BPM` : `${min}–${max} BPM`),
    next: "Next mix",
    notForMe: "Not for me",
  },

  /** 下部のツールバー */
  toolbar: {
    label: "Panels",
    timer: "Timer",
    music: "Music",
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

  musicPanel: {
    title: "Music",
    bpm: "BPM",
    bpmChips: "Common BPMs",
    bpmRange: (genre: string, min: number, max: number) => `${genre}: ${min}–${max} BPM`,
    genre: "Genre",
    buildUp: "Build-up",
    buildUpHint: "Raise the tempo during each focus set",
    startBpm: "Start BPM",
    endBpm: "End BPM",
    steps: "Steps",
    /** 「Warm-up 124 → 132 → Peak 140 over 25 min」 */
    rampPreview: (bpms: readonly number[], minutes: number) =>
      `Warm-up ${[...bpms.slice(0, -1).map(String), `Peak ${bpms[bpms.length - 1]}`].join(" → ")} over ${minutes} min`,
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

  /** About・Privacy・Terms へのリンク（Settings パネルの下）。YouTube の規約で、利用規約へのリンクをアプリ内に出す */
  footer: {
    label: "About Peaktime",
    about: "About",
    privacy: "Privacy",
    terms: "Terms",
    youtubeNotice: "By using Peaktime, you agree to the",
    youtubeTerms: "YouTube Terms of Service",
    youtubeTermsUrl: LINKS.youtubeTerms,
    /** フィードバックの送り先（問い合わせ先と同じ。件名を入れておく）。問い合わせ先がなければ出さない */
    feedback: "Send feedback",
    feedbackUrl: CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Peaktime feedback")}` : null,
  },

  /** About・Privacy・Terms のページ（本文は lib/legalCopy.ts） */
  pages: {
    about,
    privacy,
    terms,
    lastUpdated: `Last updated: ${LAST_UPDATED}`,
    back: "Back to timer",
    otherPages: "More about Peaktime",
  },
} as const;
