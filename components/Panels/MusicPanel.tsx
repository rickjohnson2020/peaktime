"use client";

import { copy } from "@/lib/copy";
import { GENRES } from "@/lib/database.types";
import { BPM_BANDS } from "@/lib/rotation";
import { LIMITS, type Settings } from "@/lib/settings";
import type { useSettings } from "@/lib/useSettings";

import { Panel } from "./Panel";

// Music パネル: BPM（スライダーと、よく使う値のチップ）とジャンル。
// BPM はメインの操作（原則2）なので、リングのバッジからも1タップで開ける。

type Props = {
  id: string;
  open: boolean;
  settings: Settings;
  update: ReturnType<typeof useSettings>[1];
};

export function MusicPanel({ id, open, settings, update }: Props) {
  const t = copy.musicPanel;
  return (
    <Panel id={id} title={t.title} open={open}>
      <label className="panel-row">
        <span>{t.bpm}</span>
        <output className="text-2xl font-light tabular-nums">{settings.bpm}</output>
      </label>
      <input
        type="range"
        className="w-full"
        aria-label={t.bpm}
        min={LIMITS.bpm.min}
        max={LIMITS.bpm.max}
        step={LIMITS.bpm.step}
        value={settings.bpm}
        onChange={(e) => update({ bpm: Number(e.target.value) })}
      />
      <div className="panel-chips" role="group" aria-label={t.bpmChips}>
        {BPM_BANDS.filter((b) => b >= LIMITS.bpm.min && b <= LIMITS.bpm.max).map((bpm) => (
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
