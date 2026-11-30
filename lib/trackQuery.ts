// GET /api/tracks の、パラメータの検証と曲の選び方（純粋関数）。CLAUDE.md「BPMから曲を探す仕組み」。
//
// - 曲の BPM は範囲（bpm_min〜bpm_max）。指定 BPM との距離は「範囲の中なら0、外なら近いほうの端までの差」。
// - まず距離4以内から選び、足りなければ幅を広げる（8 → 12 → 20）。
// - 並び順: 幅の狭い段階から順に。各段階の中では Staff picks → 距離が近い順 → 再生回数の多い順。
//   （±15 の Staff pick が、±2 の曲より先に来ないようにする）
// - 最大20件。exclude の曲（ユーザーが「いらない」とした曲・聴いた曲）は除く。

import { bpmDistance } from "./bpm";
import { GENRES, type Genre, type TrackRow } from "./database.types";

export const MAX_TRACKS = 20;
/** 幅を広げる段階（± BPM） */
export const BPM_WINDOWS = [4, 8, 12, 20] as const;
export const WIDEST_WINDOW = BPM_WINDOWS[BPM_WINDOWS.length - 1];
/** UI で選べる BPM の範囲（CLAUDE.md: 90〜180）より少し広く受け付ける */
export const QUERY_BPM_MIN = 60;
export const QUERY_BPM_MAX = 220;
/** exclude に指定できる数の上限（URL が長くなりすぎないように） */
export const MAX_EXCLUDE = 100;

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** API が返す曲の項目（画面で使うものだけ） */
export type PublicTrack = Pick<
  TrackRow,
  "youtube_id" | "title" | "channel_title" | "duration_sec" | "bpm" | "bpm_min" | "bpm_max" | "genre" | "is_staff_pick"
>;

/** 候補として読む曲の項目 */
export type CandidateTrack = PublicTrack & Pick<TrackRow, "view_count">;

export type TracksQuery = { bpm: number; genre: Genre; exclude: Set<string> };

export function parseTracksQuery(params: URLSearchParams): { ok: true; query: TracksQuery } | { ok: false; error: string } {
  const bpmText = params.get("bpm");
  const bpm = Number(bpmText);
  if (bpmText === null || bpmText.trim() === "" || !Number.isInteger(bpm) || bpm < QUERY_BPM_MIN || bpm > QUERY_BPM_MAX) {
    return { ok: false, error: `bpm must be an integer from ${QUERY_BPM_MIN} to ${QUERY_BPM_MAX}` };
  }
  const genre = params.get("genre");
  if (!GENRES.includes(genre as Genre)) return { ok: false, error: `genre must be one of ${GENRES.join(", ")}` };

  const excludeText = params.get("exclude") ?? "";
  const ids = excludeText.split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length > MAX_EXCLUDE) return { ok: false, error: `exclude accepts at most ${MAX_EXCLUDE} ids` };
  if (ids.some((id) => !VIDEO_ID.test(id))) return { ok: false, error: "exclude must be comma-separated video ids" };

  return { ok: true, query: { bpm, genre: genre as Genre, exclude: new Set(ids) } };
}

type RangedTrack = CandidateTrack & { bpm_min: number; bpm_max: number };

function distanceOf(track: RangedTrack, target: number): number {
  return bpmDistance(target, track.bpm_min, track.bpm_max);
}

/** 曲が入る段階（幅）。どの段階にも入らなければ null */
function windowOf(track: RangedTrack, target: number): number | null {
  const distance = distanceOf(track, target);
  return BPM_WINDOWS.find((w) => distance <= w) ?? null;
}

/**
 * 候補から最大20件を選んで並べる。
 * 返り値の widenedTo は、実際に使った一番広い幅（±4 で足りれば 4）。候補がなければ null。
 */
export function selectTracks(
  candidates: CandidateTrack[],
  query: TracksQuery,
): { tracks: PublicTrack[]; widenedTo: number | null } {
  const usable = candidates.filter(
    (t): t is RangedTrack =>
      t.bpm_min !== null &&
      t.bpm_max !== null &&
      !query.exclude.has(t.youtube_id) &&
      windowOf(t as RangedTrack, query.bpm) !== null,
  );

  const sorted = [...usable].sort((a, b) => {
    const wa = windowOf(a, query.bpm)!;
    const wb = windowOf(b, query.bpm)!;
    if (wa !== wb) return wa - wb;
    if (a.is_staff_pick !== b.is_staff_pick) return a.is_staff_pick ? -1 : 1;
    const da = distanceOf(a, query.bpm);
    const db = distanceOf(b, query.bpm);
    if (da !== db) return da - db;
    return (b.view_count ?? 0) - (a.view_count ?? 0);
  });

  const picked = sorted.slice(0, MAX_TRACKS);
  const widenedTo = picked.length === 0 ? null : windowOf(picked[picked.length - 1], query.bpm);
  return {
    tracks: picked.map(
      ({ youtube_id, title, channel_title, duration_sec, bpm, bpm_min, bpm_max, genre, is_staff_pick }) => ({
        youtube_id,
        title,
        channel_title,
        duration_sec,
        bpm,
        bpm_min,
        bpm_max,
        genre,
        is_staff_pick,
      }),
    ),
    widenedTo,
  };
}

/** BPM の範囲が [minBpm, maxBpm] と重なる候補を読む関数。route ではデータベース、テストでは偽物 */
export type FetchWindow = (minBpm: number, maxBpm: number) => Promise<CandidateTrack[]>;

/**
 * 幅の狭い段階から順に候補を読み、使える曲が MAX_TRACKS 件そろったら止める。
 * 一番広い範囲だけを読むと、再生回数の少ない近い曲を、件数の上限で取りこぼすことがあるため。
 */
export async function collectCandidates(fetchWindow: FetchWindow, query: TracksQuery): Promise<CandidateTrack[]> {
  const byId = new Map<string, CandidateTrack>();
  for (const w of BPM_WINDOWS) {
    for (const track of await fetchWindow(query.bpm - w, query.bpm + w)) byId.set(track.youtube_id, track);
    const usable = [...byId.values()].filter((t) => !query.exclude.has(t.youtube_id));
    if (usable.length >= MAX_TRACKS) break;
  }
  return [...byId.values()];
}
