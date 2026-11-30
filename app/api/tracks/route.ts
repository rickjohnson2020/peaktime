// GET /api/tracks?bpm=140&genre=techno&exclude=id1,id2
// 指定 BPM とジャンルの曲を最大20件返す（読み取り専用。anon キーなので RLS で再生できる曲だけ見える）。
// レスポンスは CDN でキャッシュする（CLAUDE.md: s-maxage=3600, stale-while-revalidate）。

import { getAnonClient } from "@/lib/supabase";
import {
  collectCandidates,
  parseTracksQuery,
  selectTracks,
  type CandidateTrack,
  type FetchWindow,
} from "@/lib/trackQuery";

/** 1つの幅で読む候補の上限（Staff picks → 再生回数の多い順で、この件数まで） */
const CANDIDATE_LIMIT = 200;

const CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";

export async function GET(request: Request): Promise<Response> {
  const parsed = parseTracksQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const { query } = parsed;

  const client = getAnonClient();
  const fetchWindow: FetchWindow = async (minBpm, maxBpm) => {
    const { data, error } = await client
      .from("tracks")
      .select("youtube_id, title, channel_title, duration_sec, bpm, bpm_min, bpm_max, genre, is_staff_pick, view_count")
      .eq("genre", query.genre)
      // RLS でも絞られるが、意図をはっきりさせるため明示する（CLAUDE.md: 非表示や埋め込み不可の曲を返さない）
      .eq("embeddable", true)
      .eq("is_hidden", false)
      // 曲の BPM の範囲が、指定した範囲と重なるもの
      .lte("bpm_min", maxBpm)
      .gte("bpm_max", minBpm)
      .order("is_staff_pick", { ascending: false })
      .order("view_count", { ascending: false, nullsFirst: false })
      .limit(CANDIDATE_LIMIT);
    if (error) throw new Error(error.message);
    return data as CandidateTrack[];
  };

  try {
    const result = selectTracks(await collectCandidates(fetchWindow, query), query);
    return Response.json(result, { headers: { "Cache-Control": CACHE_CONTROL } });
  } catch (error) {
    console.error(JSON.stringify({ route: "tracks", message: "query failed", error: String(error) }));
    return Response.json({ error: "Failed to load tracks" }, { status: 500 });
  }
}
