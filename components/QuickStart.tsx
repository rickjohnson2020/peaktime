import Link from "next/link";

import { copy } from "@/lib/copy";
import { QUICK_START_PRESETS, type QuickStartPreset } from "@/lib/quickStart";

// クイックスタートのボタン（TASKS.md 3.4）。ページを開いてから最初に始めるまで、Start ボタンの下に出す。
// 1回押すと、BPM・ジャンル・時間を設定に入れて、タイマーと音楽を始める（原則1「ワンタップで集中を始められる」）。
// ボタンの下に、始めると YouTube の利用規約とプライバシーポリシーに同意したことになる旨を出す（YouTube API の規約）。
// 画面が狭くても収まるよう、1行目に名前、2行目に「128 · House · 25/5」を出す（狭い画面では「· 25/5」を省く）。

type Props = {
  onStart: (preset: QuickStartPreset) => void;
};

export function QuickStart({ onStart }: Props) {
  const t = copy.quickStart;
  return (
    <>
      <div role="group" aria-label={t.label} className="quick-start">
        {QUICK_START_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="quick-start-button"
            onClick={() => onStart(preset)}
          >
            {/* 読み上げの名前は見えている文字から作る（見えている文字を名前に含める: WCAG 2.5.3）。
                「· 25/5」は狭い画面では隠すので、読み上げには別に時間を添える */}
            <span className="quick-start-name">
              {t.name[preset.id]}
              <span className="sr-only">, </span>
            </span>
            <span className="quick-start-detail">
              {t.tempo(preset)}
              <span className="quick-start-timer" aria-hidden="true">
                {t.timer(preset)}
              </span>
              <span className="sr-only">{t.spokenTimer(preset)}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="quick-start-consent">
        {t.consentBefore}{" "}
        <a href={copy.footer.youtubeTermsUrl} target="_blank" rel="noopener noreferrer">
          {t.consentYouTubeTerms}
        </a>{" "}
        {t.consentAnd} <Link href="/privacy">{t.consentPrivacy}</Link>.
      </p>
    </>
  );
}
