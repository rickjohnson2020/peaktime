import { copy } from "@/lib/copy";
import { QUICK_START_PRESETS, type QuickStartPreset } from "@/lib/quickStart";

// クイックスタートのボタン（TASKS.md 3.4）。ページを開いてから最初に始めるまで、Start ボタンの下に出す。
// 1回押すと、BPM・ジャンル・時間を設定に入れて、タイマーと音楽を始める（原則1「ワンタップで集中を始められる」）。
// 画面が狭くても収まるよう、1行目に名前、2行目に「128 · House · 25/5」を出す（狭い画面では「· 25/5」を省く）。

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
          <span className="quick-start-detail">
            {t.tempo(preset)}
            {/* 狭い画面では時間（どれも 25/5）を省き、3つを1行に収める */}
            <span className="quick-start-timer">{t.timer(preset)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
