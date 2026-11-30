"use client";

import { copy } from "@/lib/copy";
import {
  canStep,
  matchingPreset,
  stepSetting,
  TIMER_PRESETS,
  type NumericSettingKey,
  type Settings,
} from "@/lib/settings";
import type { useSettings } from "@/lib/useSettings";

import { Panel } from "./Panel";
import { Stepper } from "./Stepper";

// Timer パネル: プリセットと、各フェーズの長さ・セット数の＋−、自動で次へのオン／オフ。

type Props = {
  id: string;
  open: boolean;
  settings: Settings;
  update: ReturnType<typeof useSettings>[1];
};

const STEPPERS: { key: NumericSettingKey; minutes: boolean }[] = [
  { key: "workMin", minutes: true },
  { key: "shortMin", minutes: true },
  { key: "longMin", minutes: true },
  { key: "rounds", minutes: false },
];

export function TimerPanel({ id, open, settings, update }: Props) {
  const active = matchingPreset(settings);
  const t = copy.timerPanel;

  return (
    <Panel id={id} title={t.title} open={open}>
      <div className="panel-chips" role="group" aria-label={t.presets}>
        {TIMER_PRESETS.map((p) => (
          <button
            key={`${p.workMin}-${p.shortMin}`}
            type="button"
            className="chip"
            aria-pressed={active === p}
            aria-label={t.presetLabel(p.workMin, p.shortMin, p.longMin)}
            onClick={() => update(p)}
          >
            {t.preset(p.workMin, p.shortMin)}
          </button>
        ))}
      </div>

      {STEPPERS.map(({ key, minutes }) => (
        <Stepper
          key={key}
          label={t[key as "workMin" | "shortMin" | "longMin" | "rounds"]}
          display={minutes ? t.minutes(settings[key]) : String(settings[key])}
          canDecrease={canStep(settings, key, -1)}
          canIncrease={canStep(settings, key, 1)}
          onDecrease={() => update((s) => stepSetting(s, key, -1))}
          onIncrease={() => update((s) => stepSetting(s, key, 1))}
        />
      ))}

      <label className="panel-row cursor-pointer">
        <span>{t.autoAdvance}</span>
        <input
          type="checkbox"
          checked={settings.autoAdvance}
          onChange={(e) => update({ autoAdvance: e.target.checked })}
        />
      </label>
    </Panel>
  );
}
