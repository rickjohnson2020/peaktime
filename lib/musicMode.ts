// タイマーの状態と設定から、今流すべき音楽を決める（純粋関数）。CLAUDE.md「Tempo ramp」の休憩中の動作:
// 休憩中は設定に応じて、一時停止 / 音量30% / startBpm - 15 前後のミックスに切り替える。
// 遅いミックスの BPM も、ジャンルの範囲の下限より下にはしない（範囲の外の曲はほぼないため）。

import type { Genre } from "./database.types";
import { GENRE_BPM_RANGES } from "./genreBpm";
import type { BreakMode } from "./settings";
import type { Phase } from "./timer";

/** 休憩中に「音量を下げる」ときの割合 */
export const QUIET_VOLUME_FACTOR = 0.3;
/** 休憩中に「遅いミックスに切り替える」ときの BPM の下げ幅 */
export const SLOWER_MIX_BPM_DROP = 15;

export type MusicTarget = {
  /** 曲を選ぶのに使う BPM（バッジにも出す） */
  bpm: number;
  /** プレーヤーの音量（0〜100） */
  volume: number;
  /** 休憩で音量を下げている（音量の変化をフェードにするかどうかの判断に使う） */
  quiet: boolean;
  /**
   * 休憩中で、設定が「一時停止」。タイマーの状態に関係なく、休憩中はずっと true。
   * （休憩中にタイマーを一時停止 → 再開しても、再開の操作で音楽が鳴らないようにするため）
   */
  suspended: boolean;
};

export function musicTarget(input: {
  phase: Phase;
  breakMode: BreakMode;
  bpm: number;
  genre: Genre;
  volume: number;
}): MusicTarget {
  const inBreak = input.phase !== "work";
  const mode = inBreak ? input.breakMode : null;
  return {
    bpm:
      mode === "slower"
        ? Math.max(GENRE_BPM_RANGES[input.genre].min, input.bpm - SLOWER_MIX_BPM_DROP)
        : input.bpm,
    volume: mode === "quiet" ? Math.round(input.volume * QUIET_VOLUME_FACTOR) : input.volume,
    quiet: mode === "quiet",
    suspended: mode === "pause",
  };
}
