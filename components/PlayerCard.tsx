"use client";

import type { Ref } from "react";

import { copy } from "@/lib/copy";
import type { MusicStatus } from "@/lib/useMusic";

import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from "./YouTubePlayer";

// プレーヤーのカード。上に1行（曲名・次の曲・この曲はいらない）、その下にプレーヤー。
// プレーヤーは常に見える状態で 200×200px 以上を保つ（YouTube の規約。隠さない・折りたたまない）。
// 置き場所は CSS（globals.css の .player-card）が画面幅で切り替える。iframe は1つだけ。
// 曲名は YouTube から来た信頼できないテキストなので、テキストとしてだけ表示する（CLAUDE.md）。

type Props = {
  playerRef: Ref<YouTubePlayerHandle>;
  /** 流している曲の名前。まだ流していなければ null */
  title: string | null;
  status: MusicStatus;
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
  const { playerRef, title, status, initialVolume, onNext, onNotForMe, onStateChange, onError } = props;
  const hasTrack = title !== null;

  return (
    <section aria-label={copy.player.label} className="player-card">
      <div className="player-card-bar">
        <p className="player-card-title" title={title ?? undefined}>
          {hasTrack ? copy.player.nowPlaying(title) : ""}
        </p>
        <button
          type="button"
          className="player-card-button"
          onClick={onNext}
          disabled={!hasTrack}
          aria-label={copy.player.next}
          title={copy.player.next}
        >
          <span aria-hidden="true">{"⏭︎"}</span>
        </button>
        <button
          type="button"
          className="player-card-button"
          onClick={onNotForMe}
          disabled={!hasTrack}
          aria-label={copy.player.notForMe}
          title={copy.player.notForMe}
        >
          <span aria-hidden="true">{"✕"}</span>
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
