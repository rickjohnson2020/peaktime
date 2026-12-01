import { describe, expect, it } from "vitest";

import { musicTarget } from "@/lib/musicMode";

const base = { phase: "work", breakMode: "quiet", bpm: 140, genre: "techno", volume: 70 } as const;

describe("musicTarget（休憩中の音楽）", () => {
  it("作業中は、選んだ BPM と音量のまま", () => {
    for (const breakMode of ["pause", "quiet", "slower"] as const) {
      expect(musicTarget({ ...base, breakMode })).toEqual({ bpm: 140, volume: 70, quiet: false, suspended: false, stage: null });
    }
  });

  it("休憩中・音量を下げる: 音量を30%にする（BPM はそのまま）", () => {
    expect(musicTarget({ ...base, phase: "short", breakMode: "quiet" })).toEqual({
      bpm: 140,
      volume: 21,
      quiet: true,
      suspended: false,
      stage: null,
    });
  });

  it("休憩中・遅いミックス: BPM を15下げる（音量はそのまま）", () => {
    expect(musicTarget({ ...base, phase: "long", breakMode: "slower" })).toEqual({
      bpm: 125,
      volume: 70,
      quiet: false,
      suspended: false,
      stage: null,
    });
  });

  it("遅いミックスでも、ジャンルの範囲の下限より下げない", () => {
    // hard-techno は 136〜165。145 - 15 = 130 は範囲の外なので 136
    expect(musicTarget({ ...base, phase: "short", breakMode: "slower", genre: "hard-techno", bpm: 145 }).bpm).toBe(136);
    // 範囲の中に収まるときは、そのまま15下げる
    expect(musicTarget({ ...base, phase: "short", breakMode: "slower", genre: "hard-techno", bpm: 160 }).bpm).toBe(145);
  });

  it("休憩中・一時停止: 休憩中は止める（BPM と音量はそのまま）", () => {
    expect(musicTarget({ ...base, phase: "short", breakMode: "pause" })).toEqual({
      bpm: 140,
      volume: 70,
      quiet: false,
      suspended: true,
      stage: null,
    });
  });
});

describe("musicTarget（Build-up）", () => {
  const ramp = { startBpm: 124, endBpm: 140, steps: 3 };
  const work = { ...base, ramp, workSec: 1500 };

  it("作業中は、経過時間のステージの BPM（0分・8分20秒・16分40秒で 124 / 132 / 140）", () => {
    expect(musicTarget({ ...work, elapsedSec: 0 })).toMatchObject({ bpm: 124, stage: { index: 0, count: 3 } });
    expect(musicTarget({ ...work, elapsedSec: 499 }).bpm).toBe(124);
    expect(musicTarget({ ...work, elapsedSec: 500 })).toMatchObject({ bpm: 132, stage: { index: 1, count: 3 } });
    expect(musicTarget({ ...work, elapsedSec: 1000 })).toMatchObject({ bpm: 140, stage: { index: 2, count: 3 } });
  });

  it("Build-up がオンなら、選んだ BPM（bpm）は使わない", () => {
    expect(musicTarget({ ...work, bpm: 150, elapsedSec: 0 }).bpm).toBe(124);
  });

  it("休憩中・遅いミックス: startBpm − 15（ジャンルの下限まで）", () => {
    expect(musicTarget({ ...work, phase: "short", breakMode: "slower", genre: "trance", ramp: { ...ramp, startBpm: 140 } }).bpm).toBe(125);
    expect(musicTarget({ ...work, phase: "short", breakMode: "slower" }).bpm).toBe(120); // techno の下限
  });

  it("休憩中・音量を下げる: 最後のステージの BPM のまま（休憩に入ったところで曲を替えない）", () => {
    expect(musicTarget({ ...work, phase: "short", breakMode: "quiet" })).toMatchObject({ bpm: 140, stage: null, quiet: true });
  });

  it("休憩中・一時停止: 最初のステージの BPM（次の作業の曲を読み込んでおく）", () => {
    expect(musicTarget({ ...work, phase: "long", breakMode: "pause" })).toMatchObject({ bpm: 124, suspended: true });
  });

  it("ステージの BPM も、ジャンルの範囲に収める", () => {
    // house は 116〜132。116 → BPM 帯 120、132 → 132
    const house = { ...work, genre: "house" as const, ramp: { startBpm: 116, endBpm: 132, steps: 2 } };
    expect(musicTarget({ ...house, elapsedSec: 0 }).bpm).toBe(120);
    expect(musicTarget({ ...house, elapsedSec: 900 }).bpm).toBe(132);
  });
});
