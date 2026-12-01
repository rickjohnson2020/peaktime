// タイマーの状態と設定から、今流すべき音楽を決める（純粋関数）。CLAUDE.md「Tempo ramp」。
//
// 作業中:
// - Build-up がオフ: 選んだ BPM のまま
// - Build-up がオン: 作業の経過時間からステージを決め、そのステージの BPM（lib/ramp.ts）
// 休憩中は設定に応じて:
// - 一時停止: 止める。Build-up なら最初のステージの BPM（次の作業の曲を、鳴らさずに読み込んでおく）
// - 音量を下げる: 音量30%。Build-up なら最後のステージの BPM のまま（休憩に入ったところで曲を替えない）
// - 遅いミックス: BPM − 15（Build-up なら startBpm − 15）
// どの BPM も、ジャンルの範囲の中に収める（範囲の外の曲はほぼないため）。

import type { Genre } from "./database.types";
import { clampBpmToGenre } from "./genreBpm";
import { buildRamp, stageIndexAt } from "./ramp";
import type { BreakMode, Settings } from "./settings";
import type { Phase } from "./timer";

/** 休憩中に「音量を下げる」ときの割合 */
export const QUIET_VOLUME_FACTOR = 0.3;
/** 休憩中に「遅いミックスに切り替える」ときの BPM の下げ幅 */
export const SLOWER_MIX_BPM_DROP = 15;

export type RampSettings = { startBpm: number; endBpm: number; steps: number };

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
  /** Build-up の作業中なら、今のステージ（0 始まり）とステージの数。それ以外は null */
  stage: { index: number; count: number } | null;
};

export function musicTarget(input: {
  phase: Phase;
  breakMode: BreakMode;
  bpm: number;
  genre: Genre;
  volume: number;
  /** Build-up がオフなら null */
  ramp?: RampSettings | null;
  /** 今のフェーズの経過時間（秒）。Build-up のステージを決めるのに使う */
  elapsedSec?: number;
  /** 作業の長さ（秒） */
  workSec?: number;
}): MusicTarget {
  const { phase, breakMode, genre, ramp = null } = input;
  const inBreak = phase !== "work";
  const mode = inBreak ? breakMode : null;
  const stages = ramp ? buildRamp(input.workSec ?? 0, ramp.startBpm, ramp.endBpm, ramp.steps) : null;

  let bpm = input.bpm;
  let stage: MusicTarget["stage"] = null;
  if (stages && !inBreak) {
    const index = stageIndexAt(stages, input.elapsedSec ?? 0);
    bpm = stages[index].bpm;
    stage = { index, count: stages.length };
  } else if (stages && mode === "quiet") {
    bpm = stages[stages.length - 1].bpm;
  } else if (stages && mode === "pause") {
    bpm = stages[0].bpm;
  }
  if (mode === "slower") bpm = (ramp ? ramp.startBpm : input.bpm) - SLOWER_MIX_BPM_DROP;

  return {
    bpm: clampBpmToGenre(bpm, genre),
    volume: mode === "quiet" ? Math.round(input.volume * QUIET_VOLUME_FACTOR) : input.volume,
    quiet: mode === "quiet",
    suspended: mode === "pause",
    stage,
  };
}

/**
 * 設定とタイマーから、今流すべき音楽を決める（画面とクイックスタートで同じ計算を使う）。
 * workSec は今の作業の長さ（動作中に設定を変えても、始めたときの長さでステージを決めるため）。省くと設定の値
 */
export function musicTargetForSettings(
  settings: Settings,
  phase: Phase,
  elapsedSec: number,
  workSec: number = settings.workMin * 60,
): MusicTarget {
  return musicTarget({
    phase,
    breakMode: settings.breakMode,
    bpm: settings.bpm,
    genre: settings.genre,
    volume: settings.volume,
    ramp: settings.rampEnabled ? { startBpm: settings.startBpm, endBpm: settings.endBpm, steps: settings.steps } : null,
    elapsedSec,
    workSec,
  });
}
