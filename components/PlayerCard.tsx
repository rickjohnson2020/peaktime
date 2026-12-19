"use client";

import type { Ref } from "react";

import { copy } from "@/lib/copy";
import type { MusicStatus } from "@/lib/useMusic";

import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from "./YouTubePlayer";

// プレーヤーのカード。上に1行（曲名・次の曲・この曲はいらない）、その下にプレーヤー。
// プレーヤーは常に見える状態で 200×200px 以上を保つ（YouTube の規約。隠さない・折りたたまない）。
// 置き場所は CSS（globals.css の .player-card）が画面幅で切り替える。iframe は1つだけ。
// 曲名の右に、その曲の BPM を小さく出す。ライブラリが少ないうちは、範囲を広げて選んだ曲が流れることがあり、
// 目標の BPM（リングのバッジ）と実際の曲がずれるため、両方を見せておく。
// 曲名は YouTube から来た信頼できないテキストなので、テキストとしてだけ表示する（CLAUDE.md）。

type Props = {
  playerRef: Ref<YouTubePlayerHandle>;
  /** 流している曲の名前。まだ流していなければ null */
  title: string | null;
  /** 流している曲の BPM の範囲。分からなければ null */
  mixBpm: { min: number; max: number } | null;
  status: MusicStatus;
  /** 再生できない曲が続いて止まった */
  playbackFailed?: boolean;
  initialVolume: number;
  onNext: () => void;
  onNotForMe: () => void;
  onStateChange?: (state: PlayerState) => void;
  onError?: (code: number) => void;
};

/** まだ曲を流していないときに、プレーヤーの上に重ねる案内（曲を読み込んだら消す） */
function emptyMessage(status: MusicStatus): string {
  switch (status) {
    case "loading":
      return copy.player.loading;
    case "empty":
      return copy.player.noMixes;
    case "error":
      return copy.player.loadFailed;
    case "ready":
      return copy.player.empty;
  }
}

export function PlayerCard(props: Props) {
  const { playerRef, title, mixBpm, status, playbackFailed = false, initialVolume, onNext, onNotForMe, onStateChange, onError } = props;
  const hasTrack = title !== null;

  return (
    <section aria-label={copy.player.label} className="player-card">
      <div className="player-card-bar">
        {/* 再生できない曲が続いたら、曲名の代わりに案内を出す（role="status" で読み上げにも伝える） */}
        <p className="player-card-title" title={title ?? undefined} role={playbackFailed ? "status" : undefined}>
          {playbackFailed ? copy.player.playbackFailed : hasTrack ? copy.player.nowPlaying(title) : ""}
        </p>
        {/* BPM は Peaktime が付けた値で、YouTube のデータではない。隣の曲名（YouTube のデータ）と区別できるよう、
            マウスを乗せたときと読み上げで伝える（YouTube API の規約 III.E.4.h） */}
        {hasTrack && mixBpm && !playbackFailed && (
          <span className="player-card-bpm" title={copy.player.mixBpmNote}>
            {copy.player.mixBpm(mixBpm.min, mixBpm.max)}
            <span className="sr-only">{`, ${copy.player.mixBpmNote}`}</span>
          </span>
        )}
        {/* アイコンだけだとタイマーの Skip（⏭）と紛らわしいので、文字のボタンにする */}
        <button type="button" className="player-card-button" onClick={onNext} disabled={!hasTrack}>
          {copy.player.next}
        </button>
        <button type="button" className="player-card-button" onClick={onNotForMe} disabled={!hasTrack}>
          {copy.player.notForMe}
        </button>
      </div>
      <div className="player-card-video">
        <YouTubePlayer
          ref={playerRef}
          initialVolume={initialVolume}
          onStateChange={onStateChange}
          onError={onError}
        />
        {!hasTrack && <p className="player-card-empty">{emptyMessage(status)}</p>}
      </div>
    </section>
  );
}
