import type { ReactNode } from "react";

// 円形の進捗リング。満タンから始まり、残り時間に合わせて減っていく。
// 中央に children（タイマーの表示）を重ねる。

const RADIUS = 47;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

type Props = {
  /** 残りの割合（1 = 満タン、0 = 終了） */
  fraction: number;
  children: ReactNode;
};

export function ProgressRing({ fraction, children }: Props) {
  return (
    // 大きさは globals.css の .ring-size（プレーヤーの置き場所に合わせて変わる）。
    // @container: 中の文字をリングの幅に合わせて伸び縮みさせる（cqw の基準になる）
    <div className="ring-size @container relative aspect-square">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="3" className="stroke-line" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          className="stroke-accent transition-[stroke-dashoffset,stroke] duration-500 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center content-center text-center">
        {children}
      </div>
    </div>
  );
}
