"use client";

import { trackEvent } from "@/lib/analytics";
import { copy } from "@/lib/copy";
import { GENRES } from "@/lib/database.types";
import { GENRE_BPM_RANGES } from "@/lib/genreBpm";
import { buildRamp } from "@/lib/ramp";
import { GENRE_BANDS } from "@/lib/rotation";
import { canStep, LIMITS, stepSetting, type Settings } from "@/lib/settings";
import type { useSettings } from "@/lib/useSettings";

import { Panel } from "./Panel";
import { Stepper } from "./Stepper";

// Music パネル: BPM（スライダーと、よく使う値のチップ）、Build-up、ジャンル。
// BPM はメインの操作（原則2）なので、リングのバッジからも1タップで開ける。
// BPM はジャンルごとの範囲の中だけで選べる（lib/genreBpm.ts）。チップはそのジャンルで集めている BPM 帯。
// ジャンルを変えて範囲の外になったら、useSettings が範囲の中の近い値に寄せる。
// Build-up（Tempo ramp）をオンにすると、作業中は BPM の代わりに開始・終了の BPM とステップ数を使うので、
// BPM のスライダーとチップを、開始・終了のスライダーとプレビューに入れ替える（切り替えのトグルは、その上に置く）。

type Props = {
  id: string;
  open: boolean;
  settings: Settings;
  update: ReturnType<typeof useSettings>[1];
};

type BpmKey = "bpm" | "startBpm" | "endBpm";

function BpmSlider(props: { label: string; settingKey: BpmKey; settings: Settings; update: Props["update"] }) {
  const { label, settingKey, settings, update } = props;
  const range = GENRE_BPM_RANGES[settings.genre];
  return (
    <>
      <label className="panel-row">
        <span>{label}</span>
        <output className="text-2xl font-light tabular-nums">{settings[settingKey]}</output>
      </label>
      <input
        type="range"
        className="w-full"
        aria-label={label}
        min={range.min}
        max={range.max}
        step={LIMITS[settingKey].step}
        value={settings[settingKey]}
        onChange={(e) => update({ [settingKey]: Number(e.target.value) })}
      />
    </>
  );
}

export function MusicPanel({ id, open, settings, update }: Props) {
  const t = copy.musicPanel;
  const range = GENRE_BPM_RANGES[settings.genre];
  const preview = buildRamp(settings.workMin * 60, settings.startBpm, settings.endBpm, settings.steps).map((s) => s.bpm);
  return (
    <Panel id={id} title={t.title} open={open}>
      <label className="panel-row cursor-pointer">
        <span>
          {t.buildUp}
          <span className="block text-xs text-dim">{t.buildUpHint}</span>
        </span>
        <input
          type="checkbox"
          checked={settings.rampEnabled}
          onChange={(e) => {
            update({ rampEnabled: e.target.checked });
            if (e.target.checked) trackEvent({ name: "build_up_enabled" });
          }}
        />
      </label>

      {settings.rampEnabled ? (
        <>
          <BpmSlider label={t.startBpm} settingKey="startBpm" settings={settings} update={update} />
          <BpmSlider label={t.endBpm} settingKey="endBpm" settings={settings} update={update} />
          <Stepper
            label={t.steps}
            display={String(settings.steps)}
            canDecrease={canStep(settings, "steps", -1)}
            canIncrease={canStep(settings, "steps", 1)}
            onDecrease={() => update((s) => stepSetting(s, "steps", -1))}
            onIncrease={() => update((s) => stepSetting(s, "steps", 1))}
          />
          <p className="text-sm text-dim tabular-nums">{t.rampPreview(preview, settings.workMin)}</p>
        </>
      ) : (
        <>
          <BpmSlider label={t.bpm} settingKey="bpm" settings={settings} update={update} />
          <p className="text-xs text-dim">{t.bpmRange(copy.genre[settings.genre], range.min, range.max)}</p>
          <div className="panel-chips" role="group" aria-label={t.bpmChips}>
            {GENRE_BANDS[settings.genre].map((bpm) => (
              <button
                key={bpm}
                type="button"
                className="chip"
                aria-pressed={settings.bpm === bpm}
                onClick={() => update({ bpm })}
              >
                {bpm}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="panel-row">
        <span>{t.genre}</span>
      </div>
      <div className="panel-chips" role="group" aria-label={t.genre}>
        {GENRES.map((genre) => (
          <button
            key={genre}
            type="button"
            className="chip"
            aria-pressed={settings.genre === genre}
            onClick={() => update({ genre })}
          >
            {copy.genre[genre]}
          </button>
        ))}
      </div>
    </Panel>
  );
}
