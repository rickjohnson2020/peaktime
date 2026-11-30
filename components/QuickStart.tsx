import { copy } from "@/lib/copy";
import { QUICK_START_PRESETS, type QuickStartPreset } from "@/lib/quickStart";

// クイックスタートのボタン（TASKS.md 3.4）。ページを開いてから最初に始めるまで、Start ボタンの下に出す。
// 1回押すと、BPM・ジャンル・時間を設定に入れて、タイマーと音楽を始める（原則1「ワンタップで集中を始められる」）。
// 画面が狭くても収まるよう、1行目にステージ名、2行目に「128 · House · 25/5」を出す。

type Props = {
  onStart: (preset: QuickStartPreset) => void;
};

export function QuickStart({ onStart }: Props) {
  const t = copy.quickStart;
  return (
    <div role="group" aria-label={t.label} className="quick-start">
      {QUICK_START_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className="quick-start-button"
          aria-label={t.ariaLabel(preset)}
          onClick={() => onStart(preset)}
        >
          <span className="quick-start-name">{t.name[preset.id]}</span>
          <span className="quick-start-detail">{t.detail(preset)}</span>
        </button>
      ))}
    </div>
  );
}
