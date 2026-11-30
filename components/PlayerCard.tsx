"use client";

import type { Ref } from "react";

import { copy } from "@/lib/copy";

import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from "./YouTubePlayer";

// プレーヤーのカード。常に見える状態で 200×200px 以上を保つ（YouTube の規約。隠さない・折りたたまない）。
// 置き場所は CSS（globals.css の .player-card）が画面幅で切り替える。iframe は1つだけ。

type Props = {
  playerRef: Ref<YouTubePlayerHandle>;
  /** まだ何も読み込んでいないときは、案内を出す（動画が読み込まれたら消す。プレーヤーの上に重ねたままにしない） */
  hasTrack: boolean;
  initialVolume: number;
  onStateChange?: (state: PlayerState) => void;
  onError?: (code: number) => void;
};

export function PlayerCard({ playerRef, hasTrack, initialVolume, onStateChange, onError }: Props) {
  return (
    <section aria-label={copy.player.label} className="player-card">
      <YouTubePlayer
        ref={playerRef}
        initialVolume={initialVolume}
        onStateChange={onStateChange}
        onError={onError}
      />
      {!hasTrack && <p className="player-card-empty">{copy.player.empty}</p>}
    </section>
  );
}
