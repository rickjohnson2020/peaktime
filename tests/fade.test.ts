import { describe, expect, it } from "vitest";

import { clampVolume, fadeVolumeAt } from "@/lib/fade";

describe("clampVolume", () => {
  it.each([
    [50, 50],
    [49.6, 50],
    [-5, 0],
    [130, 100],
    [Number.NaN, 0],
  ])("%s → %i", (input, expected) => {
    expect(clampVolume(input)).toBe(expected);
  });
});

describe("fadeVolumeAt", () => {
  it("経過時間に比例して音量を変える（3秒のフェードアウト）", () => {
    expect(fadeVolumeAt(70, 0, 3000, 0)).toBe(70);
    expect(fadeVolumeAt(70, 0, 3000, 1500)).toBe(35);
    expect(fadeVolumeAt(70, 0, 3000, 3000)).toBe(0);
  });

  it("フェードインも同じ", () => {
    expect(fadeVolumeAt(0, 80, 2000, 500)).toBe(20);
  });

  it("時間を過ぎていたら目標の音量（インターバルが遅れても終わりの時刻はずれない）", () => {
    expect(fadeVolumeAt(70, 21, 3000, 9000)).toBe(21);
  });

  it("長さが0以下なら、すぐに目標の音量", () => {
    expect(fadeVolumeAt(70, 30, 0, 0)).toBe(30);
    expect(fadeVolumeAt(70, 30, -100, 0)).toBe(30);
  });

  it("目標が範囲外でも 0〜100 に収める", () => {
    expect(fadeVolumeAt(50, 150, 1000, 1000)).toBe(100);
  });
});
