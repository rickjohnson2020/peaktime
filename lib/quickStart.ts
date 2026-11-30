// クイックスタートのプリセット（TASKS.md 3.4、CLAUDE.md 原則1「ワンタップで集中を始められる」）。
// 押すと BPM・ジャンル・タイマーの時間を設定として保存し、そのままタイマーと音楽を始める。
// 「Build-up · 124→140 · Techno」は Build-up（Phase 4）ができてから足す（名前どおりに動かないボタンは置かない）。

import type { Genre } from "./database.types";
import { clampBpmToGenre } from "./genreBpm";
import type { Settings } from "./settings";

export type QuickStartPreset = {
  id: "warm-up" | "peak";
  bpm: number;
  genre: Genre;
  workMin: number;
  shortMin: number;
  longMin: number;
};

export const QUICK_START_PRESETS: readonly QuickStartPreset[] = [
  { id: "warm-up", bpm: 128, genre: "house", workMin: 25, shortMin: 5, longMin: 15 },
  { id: "peak", bpm: 140, genre: "techno", workMin: 25, shortMin: 5, longMin: 15 },
];

/** プリセットを設定に入れる（ほかの設定はそのまま） */
export function applyQuickStart(settings: Settings, preset: QuickStartPreset): Settings {
  return {
    ...settings,
    bpm: clampBpmToGenre(preset.bpm, preset.genre),
    genre: preset.genre,
    workMin: preset.workMin,
    shortMin: preset.shortMin,
    longMin: preset.longMin,
  };
}
