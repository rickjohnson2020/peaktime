import { copy } from "@/lib/copy";
import type { Genre } from "@/lib/database.types";

// リングの中の BPM のバッジ（例: "150 BPM · Hard techno"）。押すと Music パネルが開く。
// BPM はメインの操作で、設定の奥に隠さない（原則2）。Build-up（Phase 4）では今のステージの BPM を出す。

type Props = {
  bpm: number;
  genre: Genre;
  panelId: string;
  expanded: boolean;
  onClick: () => void;
};

export function BpmBadge({ bpm, genre, panelId, expanded, onClick }: Props) {
  return (
    <button
      type="button"
      className="bpm-badge"
      data-panel-toggle="music"
      aria-expanded={expanded}
      aria-controls={panelId}
      title={copy.bpmBadgeHint}
      onClick={onClick}
    >
      <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
      <span>{copy.bpmBadge(bpm, copy.genre[genre])}</span>
    </button>
  );
}
