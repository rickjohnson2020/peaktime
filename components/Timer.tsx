import { copy } from "@/lib/copy";
import { formatRemaining } from "@/lib/format";
import type { Phase } from "@/lib/timer";

// リングの中央に出す表示（フェーズ名・残り時間・セット数）。状態は持たない。
// 文字の大きさはリングの直径に合わせて伸び縮みする（cqw = リングの幅の1%。ProgressRing がコンテナ）。
// 120分（"120:00"）のような長い表示でも、円からはみ出さない大きさにしている。

type Props = {
  phase: Phase;
  remainingMs: number;
  round: number;
  rounds: number;
};

export function Timer({ phase, remainingMs, round, rounds }: Props) {
  return (
    <>
      <div className="text-[clamp(11px,4.4cqw,20px)] font-normal tracking-[0.08em] text-accent">
        {copy.phase[phase]}
      </div>
      <div className="my-[1.2cqw] text-[clamp(34px,20cqw,150px)] leading-none font-extralight tabular-nums">
        {formatRemaining(remainingMs)}
      </div>
      <div className="text-[clamp(11px,3.1cqw,15px)] text-dim">{copy.setProgress(round, rounds)}</div>
    </>
  );
}
