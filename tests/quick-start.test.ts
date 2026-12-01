import { describe, expect, it } from "vitest";

import { GENRE_BPM_RANGES } from "@/lib/genreBpm";
import { applyQuickStart, QUICK_START_PRESETS } from "@/lib/quickStart";
import { DEFAULT_SETTINGS, normalizeSettings, toTimerConfig } from "@/lib/settings";
import { initTimerState, timerReducer } from "@/lib/useTimer";

describe("クイックスタートのプリセット", () => {
  it("CLAUDE.md の例どおり: Warm-up · 128 · House、Peak · 140 · Techno、Build-up · 124→140 · Techno（どれも 25/5）", () => {
    expect(QUICK_START_PRESETS.map((p) => [p.id, p.bpm, p.genre, p.workMin, p.shortMin, p.ramp ?? null])).toEqual([
      ["warm-up", 128, "house", 25, 5, null],
      ["peak", 140, "techno", 25, 5, null],
      ["build-up", 124, "techno", 25, 5, { startBpm: 124, endBpm: 140, steps: 3 }],
    ]);
  });

  it("Build-up のプリセットは Build-up をオンにし、ほかのプリセットはオフにする", () => {
    const on = applyQuickStart(DEFAULT_SETTINGS, QUICK_START_PRESETS[2]);
    expect(on).toMatchObject({ rampEnabled: true, startBpm: 124, endBpm: 140, steps: 3 });
    expect(applyQuickStart(on, QUICK_START_PRESETS[1]).rampEnabled).toBe(false);
  });

  it("どのプリセットの BPM も、そのジャンルの範囲に入る", () => {
    for (const p of QUICK_START_PRESETS) {
      const { min, max } = GENRE_BPM_RANGES[p.genre];
      for (const bpm of [p.bpm, p.ramp?.startBpm ?? p.bpm, p.ramp?.endBpm ?? p.bpm]) {
        expect(bpm).toBeGreaterThanOrEqual(min);
        expect(bpm).toBeLessThanOrEqual(max);
      }
    }
  });

  it("BPM・ジャンル・時間だけを設定に入れ、ほかの設定（音量・休憩中の音楽など）は残す", () => {
    const mine = { ...DEFAULT_SETTINGS, volume: 33, breakMode: "pause" as const, workMin: 50, rounds: 6, genre: "trance" as const, bpm: 132 };
    const next = applyQuickStart(mine, QUICK_START_PRESETS[1]);
    expect(next).toEqual({ ...mine, bpm: 140, genre: "techno", workMin: 25, shortMin: 5, longMin: 15 });
    expect(normalizeSettings(next)).toBe(next); // 入れた値はそのまま有効
  });
});

describe("timerReducer の startWith（クイックスタート）", () => {
  const T0 = 1_000_000;

  it("渡した設定で、最初の作業からすぐに動き出す（今のフェーズや設定に関係なく）", () => {
    const oldConfig = toTimerConfig({ ...DEFAULT_SETTINGS, workMin: 50 });
    let s = initTimerState(oldConfig);
    s = timerReducer(s, { type: "skip", config: oldConfig, now: T0 }); // 休憩に進めておく
    expect(s.timer.phase).toBe("short");

    const config = toTimerConfig(applyQuickStart(DEFAULT_SETTINGS, QUICK_START_PRESETS[0]));
    s = timerReducer(s, { type: "startWith", config, now: T0 });
    expect(s.timer).toMatchObject({ phase: "work", round: 1, status: "running", endAt: T0 + 25 * 60_000 });
  });
});
