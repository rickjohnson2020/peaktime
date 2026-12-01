// Tempo ramp（画面上の名前は Build-up）のスケジュール計算（純粋関数）。CLAUDE.md「Tempo ramp」。
//
// YouTube では再生速度を滑らかに上げられないので、1本の曲を速くするのではなく、
// 作業セッションを steps 個の同じ長さのステージに分け、ステージごとに BPM 帯の違うミックスに切り替える。
// ステージ i の目標 BPM は start + (end - start) * i / (steps - 1) を、いちばん近い BPM 帯に丸めたもの。

import { BPM_BANDS } from "./rotation";

export const MIN_RAMP_STEPS = 2;
export const MAX_RAMP_STEPS = 4;

export type RampStage = {
  /** このステージが始まる時刻（作業セッションの開始からの秒） */
  atSec: number;
  bpm: number;
};

/** いちばん近い BPM 帯（ちょうど中間なら低いほう） */
export function nearestBand(bpm: number): number {
  return BPM_BANDS.reduce((best, band) => (Math.abs(band - bpm) < Math.abs(best - bpm) ? band : best), BPM_BANDS[0]);
}

/**
 * ステージの一覧。上げる場合（start < end）も下げる場合（start > end）も同じ式で計算する。
 * steps は 2〜4 に収める。sessionSec が 0 以下なら、最初のステージだけを返す。
 */
export function buildRamp(sessionSec: number, start: number, end: number, steps: number): RampStage[] {
  const n = Math.min(MAX_RAMP_STEPS, Math.max(MIN_RAMP_STEPS, Math.round(steps)));
  if (sessionSec <= 0) return [{ atSec: 0, bpm: nearestBand(start) }];
  return Array.from({ length: n }, (_, i) => ({
    atSec: (sessionSec * i) / n,
    bpm: nearestBand(start + ((end - start) * i) / (n - 1)),
  }));
}

/** 経過時間（秒）でのステージの番号（0 始まり） */
export function stageIndexAt(stages: readonly RampStage[], elapsedSec: number): number {
  let index = 0;
  stages.forEach((stage, i) => {
    if (elapsedSec >= stage.atSec) index = i;
  });
  return index;
}
