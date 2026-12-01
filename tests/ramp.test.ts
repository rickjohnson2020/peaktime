import { describe, expect, it } from "vitest";

import { buildRamp, nearestBand, stageIndexAt } from "@/lib/ramp";

describe("buildRamp（Build-up のスケジュール）", () => {
  it("25分で 124 → 140 を3ステップ: 0分・8分20秒・16分40秒に 124 / 132 / 140（TASKS.md 4.3 の完了条件）", () => {
    expect(buildRamp(1500, 124, 140, 3)).toEqual([
      { atSec: 0, bpm: 124 },
      { atSec: 500, bpm: 132 },
      { atSec: 1000, bpm: 140 },
    ]);
  });

  it("2ステップ: 前半が開始 BPM、後半が終了 BPM", () => {
    expect(buildRamp(1500, 128, 140, 2)).toEqual([
      { atSec: 0, bpm: 128 },
      { atSec: 750, bpm: 140 },
    ]);
  });

  it("4ステップ: 途中の BPM はいちばん近い BPM 帯に丸める（124 → 145 は 124 / 132 / 136 / 145）", () => {
    // 124 + 21 × 1/3 = 131 → 132、124 + 21 × 2/3 = 138 → 136 か 140 のうち近い 136（差2）。
    expect(buildRamp(3600, 124, 145, 4)).toEqual([
      { atSec: 0, bpm: 124 },
      { atSec: 900, bpm: 132 },
      { atSec: 1800, bpm: 136 },
      { atSec: 2700, bpm: 145 },
    ]);
  });

  it("下げる場合も同じ式（140 → 124 は 140 / 132 / 124）", () => {
    expect(buildRamp(1500, 140, 124, 3).map((s) => s.bpm)).toEqual([140, 132, 124]);
  });

  it("開始・終了も BPM 帯に丸める（127 → 139 は 128 / 132 / 140）", () => {
    expect(buildRamp(1500, 127, 139, 3).map((s) => s.bpm)).toEqual([128, 132, 140]);
  });

  it("steps は 2〜4 に収める", () => {
    expect(buildRamp(1500, 124, 140, 1)).toHaveLength(2);
    expect(buildRamp(1500, 124, 140, 9)).toHaveLength(4);
  });

  it("長さが 0 なら、最初のステージだけ", () => {
    expect(buildRamp(0, 124, 140, 3)).toEqual([{ atSec: 0, bpm: 124 }]);
  });
});

describe("nearestBand", () => {
  it("いちばん近い BPM 帯。ちょうど中間なら低いほう", () => {
    expect(nearestBand(131)).toBe(132);
    expect(nearestBand(130)).toBe(128);
    expect(nearestBand(155)).toBe(150);
    expect(nearestBand(165)).toBe(160);
    expect(nearestBand(100)).toBe(120);
  });
});

describe("stageIndexAt", () => {
  const stages = buildRamp(1500, 124, 140, 3);
  it("経過時間でのステージ（境目ちょうどで次のステージ）", () => {
    expect(stageIndexAt(stages, 0)).toBe(0);
    expect(stageIndexAt(stages, 499.9)).toBe(0);
    expect(stageIndexAt(stages, 500)).toBe(1);
    expect(stageIndexAt(stages, 1499)).toBe(2);
  });
});
