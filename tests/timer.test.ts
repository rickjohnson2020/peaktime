import { describe, expect, it } from "vitest";

import {
  applyConfig,
  createTimer,
  nextPhase,
  pause,
  phaseDurationMs,
  remainingMs,
  reset,
  resume,
  skip,
  start,
  tick,
  type Phase,
  type TimerConfig,
  type TimerState,
} from "@/lib/timer";

const MIN = 60_000;
const T0 = Date.UTC(2026, 0, 1, 9, 0, 0); // 適当な基準時刻

/** 25/5、長い休憩15分、4ラウンド */
const config: TimerConfig = {
  workSec: 25 * 60,
  shortSec: 5 * 60,
  longSec: 15 * 60,
  rounds: 4,
  autoAdvance: true,
};
const manual: TimerConfig = { ...config, autoAdvance: false };

function running(phase: Phase, round: number, endAt: number): TimerState {
  return { phase, round, status: "running", endAt, remainingMs: 0, durationMs: 25 * MIN };
}

describe("createTimer", () => {
  it("ラウンド1の作業から、止まった状態で始まる", () => {
    expect(createTimer(config)).toEqual({
      phase: "work",
      round: 1,
      status: "idle",
      endAt: null,
      remainingMs: 25 * MIN,
      durationMs: 25 * MIN,
    });
  });

  it.each([
    ["作業が0秒", { workSec: 0 }],
    ["休憩がマイナス", { shortSec: -1 }],
    ["長い休憩が NaN", { longSec: Number.NaN }],
    ["ラウンドが0", { rounds: 0 }],
    ["ラウンドが小数", { rounds: 2.5 }],
  ])("不正な設定を拒否する: %s", (_label, override) => {
    const bad = { ...config, ...override };
    expect(() => {
      // 作成時に検出されないもの（休憩の長さ）は、そのフェーズに進むときに検出される
      let s = createTimer(bad);
      for (let i = 0; i < 10; i++) s = skip(s, bad, T0);
    }).toThrow(RangeError);
  });
});

describe("start / pause / resume", () => {
  it("開始すると、終了時刻が now + 残り時間になる", () => {
    const s = start(createTimer(config), T0);
    expect(s.status).toBe("running");
    expect(s.endAt).toBe(T0 + 25 * MIN);
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN);
  });

  it("動作中に start しても何も変わらない（同じオブジェクトを返す）", () => {
    const s = start(createTimer(config), T0);
    expect(start(s, T0 + MIN)).toBe(s);
  });

  it("一時停止中の時間は数えない", () => {
    let s = start(createTimer(config), T0);
    s = pause(s, T0 + 10 * MIN);
    expect(s).toMatchObject({ status: "paused", endAt: null, remainingMs: 15 * MIN });
    expect(remainingMs(s, T0 + 60 * MIN)).toBe(15 * MIN); // 1時間たっても減らない

    s = resume(s, T0 + 60 * MIN);
    expect(s.status).toBe("running");
    expect(s.endAt).toBe(T0 + 75 * MIN);
  });

  it("秒の途中で止めても、ミリ秒単位で残りを保つ", () => {
    let s = start(createTimer(config), T0);
    s = pause(s, T0 + 1234);
    expect(s.remainingMs).toBe(25 * MIN - 1234);
  });

  it("終了時刻を過ぎてから pause しても、残りは 0 未満にならない", () => {
    const s = pause(start(createTimer(config), T0), T0 + 30 * MIN);
    expect(s.remainingMs).toBe(0);
  });

  it("状態に合わない操作は何もしない", () => {
    const idle = createTimer(config);
    expect(pause(idle, T0)).toBe(idle);
    expect(resume(idle, T0)).toBe(idle);
    const run = start(idle, T0);
    expect(resume(run, T0)).toBe(run);
    const paused = pause(run, T0 + MIN);
    expect(pause(paused, T0 + 2 * MIN)).toBe(paused);
  });

  it("一時停止中から start しても再開できる（Space キーの切り替え用）", () => {
    const paused = pause(start(createTimer(config), T0), T0 + 5 * MIN);
    expect(start(paused, T0 + 6 * MIN).endAt).toBe(T0 + 26 * MIN);
  });
});

describe("reset", () => {
  it("今のフェーズを最初から、止まった状態にする", () => {
    const s = start(skip(createTimer(config), config, T0), T0); // 短い休憩
    expect(reset(s, config)).toEqual({
      phase: "short",
      round: 1,
      status: "idle",
      endAt: null,
      remainingMs: 5 * MIN,
      durationMs: 5 * MIN,
    });
  });
});

describe("skip", () => {
  it("動作中なら、次のフェーズを今の時刻からすぐに始める", () => {
    const s = skip(start(createTimer(config), T0), config, T0 + 10 * MIN);
    expect(s).toMatchObject({ phase: "short", round: 1, status: "running" });
    expect(s.endAt).toBe(T0 + 15 * MIN); // スキップした時刻 + 短い休憩5分
    expect(remainingMs(s, T0 + 10 * MIN)).toBe(5 * MIN);
  });

  it("スキップのあとも tick でそのまま進み続ける", () => {
    const s = skip(start(createTimer(config), T0), config, T0 + 10 * MIN);
    const r = tick(s, config, T0 + 15 * MIN);
    expect(r.state).toMatchObject({ phase: "work", round: 2, status: "running" });
    expect(r.transitions).toEqual([{ from: "short", to: "work", at: T0 + 15 * MIN }]);
  });

  it("止まっているときは、次のフェーズも止まった状態で始まる", () => {
    const expected = { phase: "short", round: 1, status: "idle", endAt: null, remainingMs: 5 * MIN, durationMs: 5 * MIN };
    expect(skip(createTimer(config), config, T0)).toEqual(expected);

    const paused = pause(start(createTimer(config), T0), T0 + 10 * MIN);
    expect(skip(paused, config, T0 + 20 * MIN)).toEqual(expected);
  });

  it("autoAdvance がオフでも、動作中のスキップは動いたまま進む（ユーザーの明示的な操作のため）", () => {
    const s = skip(start(createTimer(manual), T0), manual, T0 + MIN);
    expect(s.status).toBe("running");
  });

  it("最後のラウンドの作業のあとは長い休憩、その次はラウンド1の作業", () => {
    const seen: string[] = [];
    let s = createTimer(config);
    for (let i = 0; i < 9; i++) {
      seen.push(`${s.phase}${s.round}`);
      s = skip(s, config, T0);
    }
    expect(seen).toEqual([
      "work1", "short1", "work2", "short2", "work3", "short3", "work4", "long4", "work1",
    ]);
  });

  it("1ラウンドの設定では、作業のたびに長い休憩になる", () => {
    const one = { ...config, rounds: 1 };
    expect(nextPhase(one, "work", 1)).toEqual({ phase: "long", round: 1 });
    expect(nextPhase(one, "long", 1)).toEqual({ phase: "work", round: 1 });
  });
});

describe("tick", () => {
  it("終了時刻の前は何もしない（同じオブジェクトを返す）", () => {
    const s = start(createTimer(config), T0);
    const r = tick(s, config, T0 + 25 * MIN - 1);
    expect(r.state).toBe(s);
    expect(r.transitions).toEqual([]);
  });

  it("止まっているときは何もしない", () => {
    const idle = createTimer(config);
    expect(tick(idle, config, T0 + 999 * MIN).state).toBe(idle);
    const paused = pause(start(idle, T0), T0 + MIN);
    expect(tick(paused, config, T0 + 999 * MIN).state).toBe(paused);
  });

  it("ちょうど終了時刻で次のフェーズに進む", () => {
    const s = start(createTimer(config), T0);
    const r = tick(s, config, T0 + 25 * MIN);
    expect(r.state).toMatchObject({ phase: "short", round: 1, status: "running" });
    expect(r.transitions).toEqual([{ from: "work", to: "short", at: T0 + 25 * MIN }]);
  });

  it("次のフェーズは、tick が遅れても前の終了時刻から数える（ずれが積み重ならない）", () => {
    const s = start(createTimer(config), T0);
    const r = tick(s, config, T0 + 25 * MIN + 900); // 0.9秒遅れて tick
    expect(r.state.endAt).toBe(T0 + 30 * MIN); // 遅れの分だけ後ろにずれない
    expect(remainingMs(r.state, T0 + 25 * MIN + 900)).toBe(5 * MIN - 900);
  });

  it("autoAdvance がオフなら、次のフェーズで止まって待つ", () => {
    const s = start(createTimer(manual), T0);
    const r = tick(s, manual, T0 + 25 * MIN + 500);
    expect(r.state).toEqual({
      phase: "short",
      round: 1,
      status: "idle",
      endAt: null,
      remainingMs: 5 * MIN,
      durationMs: 5 * MIN,
    });
    expect(r.transitions).toHaveLength(1);
  });

  it("長い休憩を含む1サイクル（autoAdvance）", () => {
    // 4ラウンド: (25+5)*3 + 25 + 15 = 130分で、ラウンド1の作業に戻る
    const expected: [number, Phase, number][] = [
      [25, "short", 1],
      [30, "work", 2],
      [55, "short", 2],
      [60, "work", 3],
      [85, "short", 3],
      [90, "work", 4],
      [115, "long", 4],
      [130, "work", 1],
    ];

    let s = start(createTimer(config), T0);
    for (const [atMin, phase, round] of expected) {
      const before = tick(s, config, T0 + atMin * MIN - 1);
      expect(before.transitions).toEqual([]); // 直前ではまだ切り替わらない

      const r = tick(s, config, T0 + atMin * MIN);
      expect(r.transitions).toHaveLength(1);
      expect(r.transitions[0].at).toBe(T0 + atMin * MIN);
      expect(r.state).toMatchObject({ phase, round, status: "running" });
      s = r.state;
    }
    // 次のサイクルのラウンド1の作業は 130 + 25 = 155分に終わる
    expect(s.endAt).toBe(T0 + 155 * MIN);
  });

  it("長い休憩を含む1サイクル（autoAdvance オフ。毎回 start する）", () => {
    let s = start(createTimer(manual), T0);
    let now = T0;
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      now = s.endAt!;
      const r = tick(s, manual, now);
      seen.push(`${r.state.phase}${r.state.round}`);
      s = start(r.state, now + 2 * MIN); // ユーザーが2分後に Start を押す
    }
    expect(seen).toEqual([
      "short1", "work2", "short2", "work3", "short3", "work4", "long4", "work1",
    ]);
  });

  describe("長時間あいたあとの tick（タブが10分スリープしていた場合）", () => {
    it("autoAdvance: 過ぎた分のフェーズをまとめて進め、正しい位置に追いつく", () => {
      // 作業の残り3分の時点でタブがスリープし、10分後に復帰した
      const s = running("work", 1, T0 + 3 * MIN);
      const now = T0 + 10 * MIN;
      const r = tick(s, config, now);

      // 作業は T0+3 に終わり、短い休憩は T0+8 に終わり、ラウンド2の作業が T0+8 に始まっている
      expect(r.transitions).toEqual([
        { from: "work", to: "short", at: T0 + 3 * MIN },
        { from: "short", to: "work", at: T0 + 8 * MIN },
      ]);
      expect(r.state).toMatchObject({ phase: "work", round: 2, status: "running" });
      expect(r.state.endAt).toBe(T0 + 33 * MIN);
      expect(remainingMs(r.state, now)).toBe(23 * MIN); // 作業が始まって2分たった位置
    });

    it("autoAdvance オフ: 最初の切り替わりで止まり、休憩の時間は減っていない", () => {
      const s = running("work", 1, T0 + 3 * MIN);
      const r = tick(s, manual, T0 + 10 * MIN);
      expect(r.transitions).toHaveLength(1);
      expect(r.state).toMatchObject({ phase: "short", status: "idle", remainingMs: 5 * MIN });
    });

    it("1日あいても、無限ループにならずに正しいフェーズになる", () => {
      const s = start(createTimer(config), T0);
      const now = T0 + 24 * 60 * MIN;
      const r = tick(s, config, now);

      // 1サイクル130分。1440分 = 11サイクル（1430分）+ 10分 → ラウンド1の作業の10分目
      expect(r.transitions).toHaveLength(11 * 8);
      expect(r.state).toMatchObject({ phase: "work", round: 1, status: "running" });
      expect(remainingMs(r.state, now)).toBe(15 * MIN);
    });
  });
});

describe("phaseDurationMs", () => {
  it("秒の設定をミリ秒にする", () => {
    expect(phaseDurationMs(config, "work")).toBe(25 * MIN);
    expect(phaseDurationMs(config, "short")).toBe(5 * MIN);
    expect(phaseDurationMs(config, "long")).toBe(15 * MIN);
  });
});

describe("applyConfig（設定を変えたとき）", () => {
  const longer: TimerConfig = { ...config, workSec: 50 * 60, shortSec: 10 * 60 };

  it("まだ始めていなければ、新しい長さをすぐに反映する", () => {
    const s = applyConfig(createTimer(config), longer);
    expect(s).toMatchObject({ status: "idle", remainingMs: 50 * MIN, durationMs: 50 * MIN });
  });

  it("動作中は、今のフェーズを元の長さのまま続け、次のフェーズから新しい長さを使う", () => {
    const s = applyConfig(start(createTimer(config), T0), longer);
    expect(s.endAt).toBe(T0 + 25 * MIN); // 今の作業は 25 分のまま
    expect(s.durationMs).toBe(25 * MIN); // 進捗リングも元の長さで計算する

    const r = tick(s, longer, T0 + 25 * MIN);
    expect(r.state).toMatchObject({ phase: "short", durationMs: 10 * MIN });
    expect(r.state.endAt).toBe(T0 + 35 * MIN); // 次の休憩は新しい 10 分
  });

  it("一時停止中も、途中までの進み具合を消さない", () => {
    const paused = pause(start(createTimer(config), T0), T0 + 10 * MIN);
    const s = applyConfig(paused, longer);
    expect(s).toMatchObject({ status: "paused", remainingMs: 15 * MIN, durationMs: 25 * MIN });
  });

  it("ラウンド数を今のラウンドより少なくしたら、今のラウンドを合わせる", () => {
    let s = createTimer(config);
    for (let i = 0; i < 6; i++) s = skip(s, config, T0); // work4
    expect(s.round).toBe(4);

    const two = { ...config, rounds: 2 };
    s = applyConfig(s, two);
    expect(s.round).toBe(2);
    expect(nextPhase(two, s.phase, s.round)).toEqual({ phase: "long", round: 2 });
  });

  it("変わるものがなければ同じオブジェクトを返す", () => {
    const idle = createTimer(config);
    expect(applyConfig(idle, { ...config })).toBe(idle);
    const run = start(idle, T0);
    expect(applyConfig(run, longer)).toBe(run);
  });

  it("reset は新しい設定の長さでやり直す", () => {
    const s = start(createTimer(config), T0);
    expect(reset(s, longer)).toMatchObject({ status: "idle", remainingMs: 50 * MIN, durationMs: 50 * MIN });
  });
});
