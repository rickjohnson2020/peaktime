import { copy } from "@/lib/copy";
import { formatRemaining } from "@/lib/format";
import type { Phase } from "@/lib/timer";

// リングの中央に出す表示（フェーズ名・残り時間・セット数）。状態は持たない。
// Build-up の作業中は、フェーズ名に今のステージを添える（例: "Focus · Warm-up"）。
// 文字の大きさはリングの直径に合わせて伸び縮みする（cqw = リングの幅の1%。ProgressRing がコンテナ）。
// 120分（"120:00"）のような長い表示でも、円からはみ出さない大きさにしている。
// 押すと Timer パネルが開くボタンの中に置くので、div ではなく span（block）で組む（button の中には div を置けない）。

type Props = {
  phase: Phase;
  remainingMs: number;
  round: number;
  rounds: number;
  /** Build-up の作業中なら、今のステージ。それ以外は null */
  stage?: { index: number; count: number } | null;
};

export function Timer({ phase, remainingMs, round, rounds, stage = null }: Props) {
  return (
    <>
      <span className="block text-[clamp(11px,4.4cqw,20px)] font-normal tracking-[0.08em] text-accent">
        {stage ? copy.phaseWithStage(copy.phase[phase], stage.index, stage.count) : copy.phase[phase]}
      </span>
      <span className="my-[1.2cqw] block text-[clamp(34px,20cqw,150px)] leading-none font-extralight tabular-nums">
        {formatRemaining(remainingMs)}
      </span>
      <span className="block text-[clamp(11px,3.1cqw,15px)] text-dim">{copy.setProgress(round, rounds)}</span>
    </>
  );
}
