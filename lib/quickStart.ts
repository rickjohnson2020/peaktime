// クイックスタートのプリセット（TASKS.md 3.4 / 4.3、CLAUDE.md 原則1「ワンタップで集中を始められる」）。
// 押すと BPM・ジャンル・タイマーの時間（Build-up なら開始・終了の BPM とステップ数も）を設定として保存し、
// そのままタイマーと音楽を始める。

import type { Genre } from "./database.types";
import { clampBpmToGenre } from "./genreBpm";
import type { RampSettings } from "./musicMode";
import type { Settings } from "./settings";

export type QuickStartPreset = {
  id: "warm-up" | "peak" | "build-up";
  bpm: number;
  genre: Genre;
  workMin: number;
  shortMin: number;
  longMin: number;
  /** Build-up のプリセットだけ */
  ramp?: RampSettings;
};

export const QUICK_START_PRESETS: readonly QuickStartPreset[] = [
  { id: "warm-up", bpm: 128, genre: "house", workMin: 25, shortMin: 5, longMin: 15 },
  { id: "peak", bpm: 140, genre: "techno", workMin: 25, shortMin: 5, longMin: 15 },
  {
    id: "build-up",
    bpm: 124,
    genre: "techno",
    workMin: 25,
    shortMin: 5,
    longMin: 15,
    ramp: { startBpm: 124, endBpm: 140, steps: 3 },
  },
];

/** プリセットを設定に入れる（ほかの設定はそのまま）。Build-up でないプリセットは Build-up をオフにする */
export function applyQuickStart(settings: Settings, preset: QuickStartPreset): Settings {
  return {
    ...settings,
    bpm: clampBpmToGenre(preset.bpm, preset.genre),
    genre: preset.genre,
    workMin: preset.workMin,
    shortMin: preset.shortMin,
    longMin: preset.longMin,
    rampEnabled: preset.ramp !== undefined,
    ...(preset.ramp && {
      startBpm: clampBpmToGenre(preset.ramp.startBpm, preset.genre),
      endBpm: clampBpmToGenre(preset.ramp.endBpm, preset.genre),
      steps: preset.ramp.steps,
    }),
  };
}
