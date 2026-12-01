import { describe, expect, it } from "vitest";

import { GENRES } from "@/lib/database.types";
import { clampBpmToGenre, GENRE_BPM_RANGES } from "@/lib/genreBpm";
import { GENRE_BANDS } from "@/lib/rotation";
import {
  canStep,
  clampSetting,
  DEFAULT_SETTINGS,
  LIMITS,
  matchingPreset,
  normalizeSettings,
  parseSettings,
  stepSetting,
  TIMER_PRESETS,
  toTimerConfig,
  type Settings,
} from "@/lib/settings";
import { loadSettings, saveSettings, SETTINGS_KEY, type KeyValueStorage } from "@/lib/storage";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const custom: Settings = {
  workMin: 40,
  shortMin: 7,
  longMin: 25,
  rounds: 3,
  autoAdvance: false,
  breakMode: "slower",
  volume: 42,
  bpm: 140,
  genre: "hard-techno",
  rampEnabled: true,
  startBpm: 140,
  endBpm: 160,
  steps: 4,
  chime: false,
  notifications: true,
};

describe("parseSettings", () => {
  it("正しい値はそのまま使う", () => {
    expect(parseSettings(custom)).toEqual(custom);
  });

  it.each([
    ["null", null],
    ["文字列", "hello"],
    ["配列", [1, 2]],
    ["空のオブジェクト", {}],
  ])("中身が使えない（%s）なら初期値", (_label, raw) => {
    expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it("不正な項目だけを初期値に戻し、ほかの項目は残す", () => {
    const parsed = parseSettings({
      ...custom,
      workMin: "40", // 型が違う
      breakMode: "loud", // 知らない値
      genre: "dubstep", // 知らないジャンル
      chime: 1, // 型が違う
      volume: Number.NaN,
    });
    expect(parsed).toEqual({
      ...custom,
      workMin: DEFAULT_SETTINGS.workMin,
      breakMode: DEFAULT_SETTINGS.breakMode,
      genre: DEFAULT_SETTINGS.genre,
      chime: DEFAULT_SETTINGS.chime,
      volume: DEFAULT_SETTINGS.volume,
      endBpm: 150, // ジャンルが techno に戻ったので、techno の上限に寄る
    });
  });

  it("範囲外の数値は範囲内に収め、step にそろえる", () => {
    const parsed = parseSettings({ ...custom, workMin: 999, shortMin: 0, rounds: 2.6, longMin: 22, bpm: 300 });
    expect(parsed).toMatchObject({ workMin: 120, shortMin: 1, rounds: 3, longMin: 20, bpm: 165 }); // bpm は hard-techno の上限
  });

  it("知らない項目は捨てる（古い版の apiKey など）", () => {
    expect(parseSettings({ ...custom, apiKey: "test-dummy" })).not.toHaveProperty("apiKey");
  });
});

describe("＋−ボタン", () => {
  it("step ずつ増減し、範囲の端で止まる", () => {
    expect(stepSetting(DEFAULT_SETTINGS, "workMin", 1).workMin).toBe(30);
    expect(stepSetting(DEFAULT_SETTINGS, "shortMin", -1).shortMin).toBe(4);

    const atMax = { ...DEFAULT_SETTINGS, workMin: 120 };
    expect(stepSetting(atMax, "workMin", 1)).toBe(atMax); // 変わらなければ同じオブジェクト
    expect(canStep(atMax, "workMin", 1)).toBe(false);
    expect(canStep(atMax, "workMin", -1)).toBe(true);

    const atMin = { ...DEFAULT_SETTINGS, rounds: 1 };
    expect(canStep(atMin, "rounds", -1)).toBe(false);
  });

  it("clampSetting は範囲と step にそろえる", () => {
    expect(clampSetting("workMin", 3)).toBe(5);
    expect(clampSetting("workMin", 27)).toBe(25);
    expect(clampSetting("volume", 101)).toBe(100);
  });
});

describe("プリセット", () => {
  it("CLAUDE.md の 25/5、45/10、50/10、90/15 がある", () => {
    expect(TIMER_PRESETS.map((p) => `${p.workMin}/${p.shortMin}`)).toEqual([
      "25/5", "45/10", "50/10", "90/15",
    ]);
  });

  it("今の設定に一致するプリセットを返す（なければカスタム = null）", () => {
    expect(matchingPreset(DEFAULT_SETTINGS)).toBe(TIMER_PRESETS[0]);
    expect(matchingPreset({ ...DEFAULT_SETTINGS, ...TIMER_PRESETS[3] })).toBe(TIMER_PRESETS[3]);
    expect(matchingPreset(custom)).toBeNull();
  });
});

describe("toTimerConfig", () => {
  it("分を秒にする", () => {
    expect(toTimerConfig(custom)).toEqual({
      workSec: 2400,
      shortSec: 420,
      longSec: 1500,
      rounds: 3,
      autoAdvance: false,
    });
  });
});

describe("storage", () => {
  it("保存した設定を読み込める（リロード後も残る）", () => {
    const storage = memoryStorage();
    expect(saveSettings(custom, storage)).toBe(true);
    expect(JSON.parse(storage.data[SETTINGS_KEY])).toEqual(custom);
    expect(loadSettings(storage)).toEqual(custom);
  });

  it("何も保存されていなければ初期値", () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it("壊れた JSON なら初期値", () => {
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: "{not json" }))).toEqual(DEFAULT_SETTINGS);
  });

  it("ストレージが使えない環境でも例外を出さない", () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(custom, broken)).toBe(false);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(custom, null)).toBe(false);
  });
});

describe("ジャンルごとの BPM の範囲", () => {
  it("BPM をジャンルの範囲に収める（読み込んだ設定も）", () => {
    expect(parseSettings({ ...DEFAULT_SETTINGS, genre: "hard-techno", bpm: 120 }).bpm).toBe(136);
    expect(parseSettings({ ...DEFAULT_SETTINGS, genre: "drum-and-bass", bpm: 140 }).bpm).toBe(160);
    expect(parseSettings({ ...DEFAULT_SETTINGS, genre: "house", bpm: 180 }).bpm).toBe(132);
  });

  it("ジャンルを変えて範囲の外になったら、近い端に寄せる。範囲の中ならそのまま", () => {
    const techno128 = { ...DEFAULT_SETTINGS, genre: "techno" as const, bpm: 128 };
    expect(normalizeSettings({ ...techno128, genre: "hard-techno" }).bpm).toBe(136);
    expect(normalizeSettings({ ...techno128, genre: "house" }).bpm).toBe(128);
    expect(normalizeSettings(techno128)).toBe(techno128); // 変わらなければ同じオブジェクト
  });
});

describe("GENRE_BPM_RANGES", () => {
  it("取り込みで検索するどの BPM 帯も、そのジャンルの範囲に入る（片方だけ変えて食い違わない）", () => {
    for (const genre of GENRES) {
      const { min, max } = GENRE_BPM_RANGES[genre];
      for (const band of GENRE_BANDS[genre]) {
        expect(band, `${genre} ${band}`).toBeGreaterThanOrEqual(min);
        expect(band, `${genre} ${band}`).toBeLessThanOrEqual(max);
      }
    }
  });

  it("初期値の BPM は、初期値のジャンルの範囲に入る", () => {
    expect(clampBpmToGenre(DEFAULT_SETTINGS.bpm, DEFAULT_SETTINGS.genre)).toBe(DEFAULT_SETTINGS.bpm);
  });

  it("設定全体の BPM の上下限は、全ジャンルの範囲をまとめたもの", () => {
    expect(LIMITS.bpm.min).toBe(Math.min(...GENRES.map((g) => GENRE_BPM_RANGES[g].min)));
    expect(LIMITS.bpm.max).toBe(Math.max(...GENRES.map((g) => GENRE_BPM_RANGES[g].max)));
  });
});

describe("Build-up の設定", () => {
  it("初期値はオフ・124 → 140・3ステップ", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ rampEnabled: false, startBpm: 124, endBpm: 140, steps: 3 });
  });

  it("ステップ数は 2〜4 に収め、開始・終了の BPM はジャンルの範囲に収める", () => {
    const parsed = parseSettings({ ...DEFAULT_SETTINGS, genre: "hard-techno", steps: 9, startBpm: 120, endBpm: 200 });
    expect(parsed).toMatchObject({ steps: 4, startBpm: 136, endBpm: 165 });
    expect(parseSettings({ ...DEFAULT_SETTINGS, steps: 1 }).steps).toBe(2);
  });

  it("ジャンルを変えたら、開始・終了の BPM も範囲に寄せる", () => {
    const next = normalizeSettings({ ...DEFAULT_SETTINGS, genre: "drum-and-bass" });
    expect(next).toMatchObject({ startBpm: 160, endBpm: 160 });
  });
});
