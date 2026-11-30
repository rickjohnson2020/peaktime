import { describe, expect, it } from "vitest";

import { musicTarget } from "@/lib/musicMode";

const base = { phase: "work", breakMode: "quiet", bpm: 140, genre: "techno", volume: 70 } as const;

describe("musicTarget（休憩中の音楽）", () => {
  it("作業中は、選んだ BPM と音量のまま", () => {
    for (const breakMode of ["pause", "quiet", "slower"] as const) {
      expect(musicTarget({ ...base, breakMode })).toEqual({ bpm: 140, volume: 70, quiet: false, suspended: false });
    }
  });

  it("休憩中・音量を下げる: 音量を30%にする（BPM はそのまま）", () => {
    expect(musicTarget({ ...base, phase: "short", breakMode: "quiet" })).toEqual({
      bpm: 140,
      volume: 21,
      quiet: true,
      suspended: false,
    });
  });

  it("休憩中・遅いミックス: BPM を15下げる（音量はそのまま）", () => {
    expect(musicTarget({ ...base, phase: "long", breakMode: "slower" })).toEqual({
      bpm: 125,
      volume: 70,
      quiet: false,
      suspended: false,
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
    });
  });
});
