import { describe, expect, it } from "vitest";

import { MIN_MUSIC_BPM, musicTarget } from "@/lib/musicMode";

const base = { phase: "work", breakMode: "quiet", bpm: 140, volume: 70 } as const;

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

  it("遅いミックスでも、BPM は下限より下げない", () => {
    expect(musicTarget({ ...base, phase: "short", breakMode: "slower", bpm: 70 }).bpm).toBe(MIN_MUSIC_BPM);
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
