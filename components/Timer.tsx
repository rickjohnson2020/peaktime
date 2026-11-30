import { copy } from "@/lib/copy";
import { formatRemaining } from "@/lib/format";
import type { Phase } from "@/lib/timer";

// リングの中央に出す表示（フェーズ名・残り時間・セット数）。状態は持たない。

type Props = {
  phase: Phase;
  remainingMs: number;
  round: number;
  rounds: number;
};

export function Timer({ phase, remainingMs, round, rounds }: Props) {
  return (
    <>
      <div className="text-[clamp(14px,2.4vmin,20px)] font-normal tracking-[0.08em] text-accent">
        {copy.phase[phase]}
      </div>
      <div className="my-1.5 text-[clamp(64px,17vmin,160px)] leading-none font-extralight tabular-nums">
        {formatRemaining(remainingMs)}
      </div>
      <div className="text-[15px] text-dim">{copy.setProgress(round, rounds)}</div>
    </>
  );
}
