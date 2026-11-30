import { describe, expect, it } from "vitest";

import { shortcutFor, type KeyInput } from "@/lib/shortcuts";
import { DEFAULT_TIMER_CONFIG } from "@/lib/timer";
import { initTimerState, timerReducer } from "@/lib/useTimer";

describe("shortcutFor", () => {
  const key = (k: string, extra: Partial<KeyInput> = {}): KeyInput => ({
    key: k,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    repeat: false,
    targetTag: "BODY",
    targetIsContentEditable: false,
    ...extra,
  });

  it("Space / N / R / F に対応する（大文字でもよい）", () => {
    expect(shortcutFor(key(" "))).toBe("toggle");
    expect(shortcutFor(key("n"))).toBe("skip");
    expect(shortcutFor(key("N"))).toBe("skip");
    expect(shortcutFor(key("r"))).toBe("reset");
    expect(shortcutFor(key("f"))).toBe("fullscreen");
    expect(shortcutFor(key("x"))).toBeNull();
  });

  it("修飾キー付き（Cmd+R の再読み込みなど）はブラウザに任せる", () => {
    expect(shortcutFor(key("r", { metaKey: true }))).toBeNull();
    expect(shortcutFor(key("r", { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(key("f", { altKey: true }))).toBeNull();
  });

  it("長押しの繰り返しでは反応しない（Space の押しっぱなしで開始と停止を繰り返さない）", () => {
    expect(shortcutFor(key(" ", { repeat: true }))).toBeNull();
  });

  it("入力欄・選択肢・スライダーの操作中は反応しない", () => {
    for (const tag of ["INPUT", "SELECT", "TEXTAREA"]) {
      expect(shortcutFor(key("n", { targetTag: tag }))).toBeNull();
    }
    expect(shortcutFor(key("n", { targetIsContentEditable: true }))).toBeNull();
  });

  it("ボタンにフォーカスがあるときの Space は、そのボタンの操作に任せる（二重に操作しない）", () => {
    expect(shortcutFor(key(" ", { targetTag: "BUTTON" }))).toBeNull();
    expect(shortcutFor(key("n", { targetTag: "BUTTON" }))).toBe("skip");
  });
});

describe("timerReducer（チャイム・通知のきっかけ）", () => {
  const config = DEFAULT_TIMER_CONFIG;
  const T0 = 1_000_000;

  it("時間切れの切り替わりだけを数え、最後の切り替わりを残す", () => {
    let s = initTimerState(config);
    s = timerReducer(s, { type: "toggle", now: T0 });
    s = timerReducer(s, { type: "tick", config, now: T0 + 60_000 });
    expect(s.transitionCount).toBe(0);

    s = timerReducer(s, { type: "tick", config, now: T0 + 25 * 60_000 });
    expect(s.transitionCount).toBe(1);
    expect(s.lastTransition).toEqual({ from: "work", to: "short", at: T0 + 25 * 60_000 });
  });

  it("スリープ明けに複数進んでも、数えるのは1回（チャイムは1回だけ）", () => {
    let s = timerReducer(initTimerState(config), { type: "toggle", now: T0 });
    s = timerReducer(s, { type: "tick", config, now: T0 + 32 * 60_000 }); // work → short → work
    expect(s.transitionCount).toBe(1);
    expect(s.lastTransition?.to).toBe("work");
  });

  it("手動のスキップは数えない（チャイムを鳴らさない）", () => {
    let s = timerReducer(initTimerState(config), { type: "toggle", now: T0 });
    s = timerReducer(s, { type: "skip", config, now: T0 + 1000 });
    expect(s.timer.phase).toBe("short");
    expect(s.transitionCount).toBe(0);
  });

  it("変化がなければ同じオブジェクトを返す", () => {
    const s = timerReducer(initTimerState(config), { type: "toggle", now: T0 });
    expect(timerReducer(s, { type: "tick", config, now: T0 + 1000 })).toBe(s);
  });
});
