// 音量のフェード（純粋関数）。CLAUDE.md「再生」: fadeTo(v, ms) は setInterval で音量を段階的に変える。
// 経過時間から音量を決めるので、インターバルが遅れても（バックグラウンドのタブなど）終わりの時刻はずれない。

/** 音量は 0〜100 の整数（YouTube の setVolume と同じ） */
export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.round(Math.min(100, Math.max(0, volume)));
}

/** フェードを始めてから elapsedMs たったときの音量。durationMs が 0 以下なら、すぐに目標の音量 */
export function fadeVolumeAt(from: number, to: number, durationMs: number, elapsedMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return clampVolume(to);
  if (elapsedMs <= 0) return clampVolume(from);
  return clampVolume(from + (to - from) * (elapsedMs / durationMs));
}
