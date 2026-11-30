"use client";

import { copy } from "@/lib/copy";
import { GENRES } from "@/lib/database.types";
import { GENRE_BPM_RANGES } from "@/lib/genreBpm";
import { GENRE_BANDS } from "@/lib/rotation";
import { LIMITS, type Settings } from "@/lib/settings";
import type { useSettings } from "@/lib/useSettings";

import { Panel } from "./Panel";

// Music パネル: BPM（スライダーと、よく使う値のチップ）とジャンル。
// BPM はメインの操作（原則2）なので、リングのバッジからも1タップで開ける。
// BPM はジャンルごとの範囲の中だけで選べる（lib/genreBpm.ts）。チップはそのジャンルで集めている BPM 帯。
// ジャンルを変えて範囲の外になったら、useSettings が範囲の中の近い値に寄せる。

type Props = {
  id: string;
  open: boolean;
  settings: Settings;
  update: ReturnType<typeof useSettings>[1];
};

export function MusicPanel({ id, open, settings, update }: Props) {
  const t = copy.musicPanel;
  const range = GENRE_BPM_RANGES[settings.genre];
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
        min={range.min}
        max={range.max}
        step={LIMITS.bpm.step}
        value={settings.bpm}
        onChange={(e) => update({ bpm: Number(e.target.value) })}
      />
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
