// 取り込みジョブ用の、tracks テーブルへの読み書き（service role キーで使う。サーバー専用）。
import "server-only";

import type { TrackInsert } from "./database.types";
import type { TrackStore } from "./ingest";
import type { ServerSupabaseClient } from "./supabase";

/** in フィルタに一度に渡す ID の数（URL が長くなりすぎないように分ける） */
const IN_FILTER_CHUNK = 100;

export function createTrackStore(client: ServerSupabaseClient): TrackStore {
  return {
    async existingIds(ids) {
      const found = new Set<string>();
      for (let i = 0; i < ids.length; i += IN_FILTER_CHUNK) {
        const { data, error } = await client
          .from("tracks")
          .select("youtube_id")
          .in("youtube_id", ids.slice(i, i + IN_FILTER_CHUNK));
        if (error) throw new Error(`Failed to read existing tracks: ${error.message}`);
        for (const row of data) found.add(row.youtube_id);
      }
      return found;
    },

    async insertTracks(tracks: TrackInsert[]) {
      // ignoreDuplicates: 同じ youtube_id の行があれば何もしない（Staff picks や非表示の設定を上書きしない）
      const { data, error } = await client
        .from("tracks")
        .upsert(tracks, { onConflict: "youtube_id", ignoreDuplicates: true })
        .select("youtube_id");
      if (error) throw new Error(`Failed to insert tracks: ${error.message}`);
      return data.length;
    },
  };
}
