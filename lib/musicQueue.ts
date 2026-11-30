// 次に流す曲の選び方と、再生を始める位置（純粋関数）。CLAUDE.md「再生」。

import type { Genre } from "./database.types";
import type { PublicTrack } from "./trackQuery";

/** 再生を始める位置の上限（長さに対する割合）。毎回同じイントロから始まらないようにする */
export const MAX_START_FRACTION = 0.4;

/**
 * 次に流す曲を選ぶ。
 * - いらない曲と、今流している曲は除く
 * - API の並び順（Staff picks → BPM が近い順 → 再生回数）を優先する
 * - 最近聴いた曲は後回しにする。全部が最近聴いた曲なら、いちばん前に聴いた曲にする
 * 選べる曲がなければ null。
 */
export function pickNextTrack(
  tracks: readonly PublicTrack[],
  options: { hidden: ReadonlySet<string>; recent: readonly string[]; currentId: string | null },
): PublicTrack | null {
  const candidates = tracks.filter((t) => !options.hidden.has(t.youtube_id) && t.youtube_id !== options.currentId);
  if (candidates.length === 0) return null;

  const fresh = candidates.find((t) => !options.recent.includes(t.youtube_id));
  if (fresh) return fresh;

  // recent は古い順（最後がいちばん新しい）。いちばん前に聴いた曲を選ぶ
  return candidates.reduce((oldest, t) =>
    options.recent.indexOf(t.youtube_id) < options.recent.indexOf(oldest.youtube_id) ? t : oldest,
  );
}

/** 再生を始める位置（秒）。長さの 0〜40% のどこか。長さが分からなければ最初から。random は 0 以上 1 未満 */
export function randomStartSeconds(durationSec: number | null, random: number): number {
  if (!durationSec || durationSec <= 0) return 0;
  return Math.floor(Math.min(Math.max(random, 0), 1) * MAX_START_FRACTION * durationSec);
}

/** 曲の一覧を取る API の URL（いらない曲はブラウザ側で除くので送らない。URL が人によって変わらず、キャッシュが効く） */
export function tracksUrl(bpm: number, genre: Genre): string {
  return `/api/tracks?${new URLSearchParams({ bpm: String(bpm), genre })}`;
}
