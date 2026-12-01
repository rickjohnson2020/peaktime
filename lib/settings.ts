// ユーザー設定の型・初期値・検証（純粋関数）。保存と読み込みは lib/storage.ts。
// localStorage の中身は信頼できない（古い形式・手で書き換えられた値など）ので、
// 読み込むときは項目ごとに検証し、不正な項目だけを初期値に戻す。

import { GENRES, type Genre } from "./database.types";
import { ANY_GENRE_BPM_RANGE, clampBpmToGenre } from "./genreBpm";
import { MAX_RAMP_STEPS, MIN_RAMP_STEPS } from "./ramp";
import type { TimerConfig } from "./timer";

/** 休憩中の音楽: 一時停止 / 音量を下げる（30%） / 遅いミックスに切り替える（CLAUDE.md「Tempo ramp」） */
export const BREAK_MODES = ["pause", "quiet", "slower"] as const;
export type BreakMode = (typeof BREAK_MODES)[number];

export type Settings = {
  /** 作業の長さ（分） */
  workMin: number;
  shortMin: number;
  longMin: number;
  /** 長い休憩までのセット数 */
  rounds: number;
  autoAdvance: boolean;
  breakMode: BreakMode;
  /** 0〜100 */
  volume: number;
  /** 選んでいる BPM（ジャンルごとの範囲の中。lib/genreBpm.ts） */
  bpm: number;
  genre: Genre;
  /** Build-up（Tempo ramp）: 作業中に startBpm から endBpm へ steps 段階で変える。オンの間は bpm の代わりに使う */
  rampEnabled: boolean;
  startBpm: number;
  endBpm: number;
  /** ステージの数（2〜4） */
  steps: number;
  chime: boolean;
  /** ブラウザ通知。オンにするのはユーザーが許可したときだけ */
  notifications: boolean;
};

export type NumericSettingKey =
  | "workMin"
  | "shortMin"
  | "longMin"
  | "rounds"
  | "volume"
  | "bpm"
  | "startBpm"
  | "endBpm"
  | "steps";

/** 数値の設定の範囲と、＋−ボタン1回で変わる量 */
export const LIMITS: Record<NumericSettingKey, { min: number; max: number; step: number }> = {
  workMin: { min: 5, max: 120, step: 5 },
  shortMin: { min: 1, max: 30, step: 1 },
  longMin: { min: 5, max: 60, step: 5 },
  rounds: { min: 1, max: 8, step: 1 },
  volume: { min: 0, max: 100, step: 1 },
  // ジャンルごとの範囲はさらに狭い（normalizeSettings で収める）
  bpm: { min: ANY_GENRE_BPM_RANGE.min, max: ANY_GENRE_BPM_RANGE.max, step: 1 },
  startBpm: { min: ANY_GENRE_BPM_RANGE.min, max: ANY_GENRE_BPM_RANGE.max, step: 1 },
  endBpm: { min: ANY_GENRE_BPM_RANGE.min, max: ANY_GENRE_BPM_RANGE.max, step: 1 },
  steps: { min: MIN_RAMP_STEPS, max: MAX_RAMP_STEPS, step: 1 },
};

export const DEFAULT_SETTINGS: Settings = {
  workMin: 25,
  shortMin: 5,
  longMin: 15,
  rounds: 4,
  autoAdvance: true,
  breakMode: "quiet",
  volume: 70,
  bpm: 128,
  genre: "techno",
  rampEnabled: false,
  startBpm: 124,
  endBpm: 140,
  steps: 3,
  chime: true,
  notifications: false,
};

/** タイマーのプリセット（CLAUDE.md: 25/5、45/10、50/10、90/15） */
export const TIMER_PRESETS = [
  { workMin: 25, shortMin: 5, longMin: 15 },
  { workMin: 45, shortMin: 10, longMin: 20 },
  { workMin: 50, shortMin: 10, longMin: 30 },
  { workMin: 90, shortMin: 15, longMin: 30 },
] as const;
export type TimerPreset = (typeof TIMER_PRESETS)[number];

/** 今の設定に一致するプリセット（なければ null = カスタム） */
export function matchingPreset(settings: Settings): TimerPreset | null {
  return (
    TIMER_PRESETS.find(
      (p) =>
        p.workMin === settings.workMin &&
        p.shortMin === settings.shortMin &&
        p.longMin === settings.longMin,
    ) ?? null
  );
}

/** 範囲内に収め、step の倍数（min 起点ではなく 0 起点）にそろえる */
export function clampSetting(key: NumericSettingKey, value: number): number {
  const { min, max, step } = LIMITS[key];
  const snapped = Math.round(value / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

/** ＋−ボタン: direction は +1 か -1 */
export function stepSetting(settings: Settings, key: NumericSettingKey, direction: 1 | -1): Settings {
  const next = clampSetting(key, settings[key] + direction * LIMITS[key].step);
  return next === settings[key] ? settings : { ...settings, [key]: next };
}

export function canStep(settings: Settings, key: NumericSettingKey, direction: 1 | -1): boolean {
  const { min, max } = LIMITS[key];
  return direction === 1 ? settings[key] < max : settings[key] > min;
}

export function toTimerConfig(settings: Settings): TimerConfig {
  return {
    workSec: settings.workMin * 60,
    shortSec: settings.shortMin * 60,
    longSec: settings.longMin * 60,
    rounds: settings.rounds,
    autoAdvance: settings.autoAdvance,
  };
}

/**
 * 項目どうしの関係を整える: BPM（Build-up の開始・終了も）を選んでいるジャンルの範囲に収める
 * （ジャンルを変えたときは近い値に寄せる）。変わらなければ同じオブジェクトを返す。
 */
export function normalizeSettings(settings: Settings): Settings {
  const bpm = clampBpmToGenre(settings.bpm, settings.genre);
  const startBpm = clampBpmToGenre(settings.startBpm, settings.genre);
  const endBpm = clampBpmToGenre(settings.endBpm, settings.genre);
  return bpm === settings.bpm && startBpm === settings.startBpm && endBpm === settings.endBpm
    ? settings
    : { ...settings, bpm, startBpm, endBpm };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 保存されていた値（JSON.parse の結果）を Settings にする。
 * 不正な項目・足りない項目は初期値にする。知らない項目は捨てる。
 */
export function parseSettings(raw: unknown): Settings {
  const src = isRecord(raw) ? raw : {};
  const num = (key: NumericSettingKey): number => {
    const v = src[key];
    return typeof v === "number" && Number.isFinite(v) ? clampSetting(key, v) : DEFAULT_SETTINGS[key];
  };
  const bool = (key: "autoAdvance" | "chime" | "notifications" | "rampEnabled"): boolean => {
    const v = src[key];
    return typeof v === "boolean" ? v : DEFAULT_SETTINGS[key];
  };
  const breakMode = BREAK_MODES.includes(src.breakMode as BreakMode)
    ? (src.breakMode as BreakMode)
    : DEFAULT_SETTINGS.breakMode;

  return normalizeSettings({
    workMin: num("workMin"),
    shortMin: num("shortMin"),
    longMin: num("longMin"),
    rounds: num("rounds"),
    autoAdvance: bool("autoAdvance"),
    breakMode,
    volume: num("volume"),
    bpm: num("bpm"),
    genre: GENRES.includes(src.genre as Genre) ? (src.genre as Genre) : DEFAULT_SETTINGS.genre,
    rampEnabled: bool("rampEnabled"),
    startBpm: num("startBpm"),
    endBpm: num("endBpm"),
    steps: num("steps"),
    chime: bool("chime"),
    notifications: bool("notifications"),
  });
}
