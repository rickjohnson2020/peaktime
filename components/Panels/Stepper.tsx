import { copy } from "@/lib/copy";

// 「ラベル ［−］ 値 ［＋］」の行。値の計算は呼び出し側（lib/settings.ts）で行う。

type Props = {
  label: string;
  /** 画面に出す値（例: "25 min"） */
  display: string;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
};

export function Stepper({ label, display, canDecrease, canIncrease, onDecrease, onIncrease }: Props) {
  return (
    <div className="panel-row">
      <span>{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="control control-square"
          onClick={onDecrease}
          disabled={!canDecrease}
          aria-label={copy.timerPanel.decrease(label)}
        >
          <span aria-hidden="true">{"−"}</span>
        </button>
        {/* 値の変化を、ボタンを押した人にだけ伝える */}
        <output className="w-[4.2em] text-center tabular-nums" aria-live="polite">
          {display}
        </output>
        <button
          type="button"
          className="control control-square"
          onClick={onIncrease}
          disabled={!canIncrease}
          aria-label={copy.timerPanel.increase(label)}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  );
}
