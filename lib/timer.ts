// ポモドーロタイマーの状態遷移（純粋関数）。
//
// - 時間は絶対時刻 `endAt`（ミリ秒）で管理し、インターバルの回数は数えない。
//   描画がずれてもタイマーはずれない。バックグラウンドのタブで tick が止まっていても、
//   次の tick（または visibilitychange のときの tick）で正しい位置に追いつく。
// - すべての関数は `now`（Date.now() の値）を引数で受け取り、現在時刻を自分で読まない。
// - 状態が変わらないときは、受け取ったオブジェクトをそのまま返す（React の再描画を減らすため）。

export type Phase = "work" | "short" | "long";

/** idle: まだ始めていない（フェーズの最初から） / running: 動作中 / paused: 一時停止中 */
export type TimerStatus = "idle" | "running" | "paused";

export type TimerConfig = {
  workSec: number;
  shortSec: number;
  longSec: number;
  /** 長い休憩までの作業セッション数（1以上） */
  rounds: number;
  /** フェーズが終わったら次のフェーズを自動で始めるか */
  autoAdvance: boolean;
};

export type TimerState = {
  phase: Phase;
  /** 1 から config.rounds まで */
  round: number;
  status: TimerStatus;
  /** running のときだけ値を持つ。フェーズが終わる絶対時刻（ms） */
  endAt: number | null;
  /** running 以外のときの残り時間（ms）。running 中は使わない */
  remainingMs: number;
};

/** フェーズの切り替わり。チャイムや通知、音楽の切り替えに使う */
export type PhaseTransition = {
  from: Phase;
  to: Phase;
  /** 切り替わった絶対時刻（ms）。前のフェーズの endAt と同じ */
  at: number;
};

export type TickResult = {
  state: TimerState;
  /** 古い順。tick が長く呼ばれなかった場合は複数になる。UI はふつう最後の1件だけを使う */
  transitions: PhaseTransition[];
};

/** 初期設定（25/5、長い休憩15分、4セット、自動で次へ）。設定の保存は Phase 1.3 で入れる */
export const DEFAULT_TIMER_CONFIG: TimerConfig = {
  workSec: 25 * 60,
  shortSec: 5 * 60,
  longSec: 15 * 60,
  rounds: 4,
  autoAdvance: true,
};

/** 追いつき処理の上限。設定が正しければ届かないが、無限ループを確実に防ぐ */
const MAX_CATCH_UP_TRANSITIONS = 10_000;

export function phaseDurationMs(config: TimerConfig, phase: Phase): number {
  const sec =
    phase === "work" ? config.workSec : phase === "short" ? config.shortSec : config.longSec;
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new RangeError(`Invalid duration for ${phase}: ${sec}`);
  }
  return sec * 1000;
}

function assertValidRounds(config: TimerConfig) {
  if (!Number.isInteger(config.rounds) || config.rounds < 1) {
    throw new RangeError(`Invalid rounds: ${config.rounds}`);
  }
}

/** 次のフェーズとラウンド（タイマーの進め方とは無関係な、フェーズの順番だけ） */
export function nextPhase(
  config: TimerConfig,
  phase: Phase,
  round: number,
): { phase: Phase; round: number } {
  assertValidRounds(config);
  if (phase === "work") {
    return { phase: round >= config.rounds ? "long" : "short", round };
  }
  // 休憩が終わったら次のラウンドへ。長い休憩のあとはラウンド1に戻る
  return { phase: "work", round: phase === "long" ? 1 : round + 1 };
}

/** 最初の状態（ラウンド1の作業、まだ始めていない） */
export function createTimer(config: TimerConfig): TimerState {
  assertValidRounds(config);
  return {
    phase: "work",
    round: 1,
    status: "idle",
    endAt: null,
    remainingMs: phaseDurationMs(config, "work"),
  };
}

/** 残り時間（ms）。0 未満にはならない */
export function remainingMs(state: TimerState, now: number): number {
  if (state.status === "running" && state.endAt !== null) {
    return Math.max(0, state.endAt - now);
  }
  return state.remainingMs;
}

/** 開始する。idle からでも paused からでも始められる。動作中なら何もしない */
export function start(state: TimerState, now: number): TimerState {
  if (state.status === "running") return state;
  return { ...state, status: "running", endAt: now + state.remainingMs };
}

/** 一時停止する。動作中でなければ何もしない */
export function pause(state: TimerState, now: number): TimerState {
  if (state.status !== "running") return state;
  return { ...state, status: "paused", endAt: null, remainingMs: remainingMs(state, now) };
}

/** 一時停止から再開する。一時停止中でなければ何もしない */
export function resume(state: TimerState, now: number): TimerState {
  if (state.status !== "paused") return state;
  return start(state, now);
}

/** 今のフェーズを最初からやり直す（止まった状態にする） */
export function reset(state: TimerState, config: TimerConfig): TimerState {
  return {
    ...state,
    status: "idle",
    endAt: null,
    remainingMs: phaseDurationMs(config, state.phase),
  };
}

/**
 * 次のフェーズへ手動で進む（Skip ボタン / N キー）。
 * - 動作中なら、次のフェーズを `now` からすぐに始める（音楽と集中を途切れさせないため）。
 * - 止まっている（idle / paused）なら、次のフェーズも止まった状態で始まる。
 * 手動のスキップなので transition は返さない（チャイム・通知を鳴らさない）。
 * 音楽の切り替えは、呼び出し側がフェーズの変化を見て行う。
 */
export function skip(state: TimerState, config: TimerConfig, now: number): TimerState {
  const next = nextPhase(config, state.phase, state.round);
  const durationMs = phaseDurationMs(config, next.phase);
  if (state.status === "running") {
    return { ...next, status: "running", endAt: now + durationMs, remainingMs: durationMs };
  }
  return { ...next, status: "idle", endAt: null, remainingMs: durationMs };
}

/**
 * 時間を進める。描画のたび（数百msごと）や visibilitychange のときに呼ぶ。
 *
 * - 終了時刻を過ぎていなければ、何もしない。
 * - autoAdvance: 次のフェーズを、前のフェーズの endAt から始める（呼ばれた時刻からではない）。
 *   tick が長く呼ばれなかった場合は、過ぎた分のフェーズをまとめて進める。
 * - autoAdvance でない: 次のフェーズに進み、止まった状態で待つ。
 */
export function tick(state: TimerState, config: TimerConfig, now: number): TickResult {
  if (state.status !== "running" || state.endAt === null || now < state.endAt) {
    return { state, transitions: [] };
  }

  const transitions: PhaseTransition[] = [];
  let { phase, round } = state;
  let endAt = state.endAt;

  while (now >= endAt) {
    if (transitions.length >= MAX_CATCH_UP_TRANSITIONS) {
      throw new Error("Timer could not catch up: too many phase transitions");
    }
    const next = nextPhase(config, phase, round);
    transitions.push({ from: phase, to: next.phase, at: endAt });
    phase = next.phase;
    round = next.round;

    if (!config.autoAdvance) {
      return {
        state: {
          phase,
          round,
          status: "idle",
          endAt: null,
          remainingMs: phaseDurationMs(config, phase),
        },
        transitions,
      };
    }
    endAt += phaseDurationMs(config, phase);
  }

  return {
    state: { phase, round, status: "running", endAt, remainingMs: endAt - now },
    transitions,
  };
}
