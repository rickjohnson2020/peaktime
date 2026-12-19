// cron ジョブ（取り込み・死活チェック）用の、tracks テーブルへの読み書き（service role キーで使う。サーバー専用）。
import "server-only";

import type { TrackInsert, TrackUpdate } from "./database.types";
import type { HealthStore } from "./health";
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

export function createHealthStore(client: ServerSupabaseClient): HealthStore {
  return {
    async countTracks() {
      const { count, error } = await client.from("tracks").select("*", { count: "exact", head: true });
      if (error) throw new Error(`Failed to count tracks: ${error.message}`);
      return count ?? 0;
    },

    async oldestTrackIds(limit) {
      // 未確認（null）を先頭に、確認が古い順。死活チェック用のインデックス（last_checked_at nulls first）を使う
      const { data, error } = await client
        .from("tracks")
        .select("youtube_id")
        .order("last_checked_at", { ascending: true, nullsFirst: true })
        .limit(limit);
      if (error) throw new Error(`Failed to read tracks to check: ${error.message}`);
      return data.map((row) => row.youtube_id);
    },

    async updateTrack(youtubeId: string, update: TrackUpdate) {
      const { error } = await client.from("tracks").update(update).eq("youtube_id", youtubeId);
      if (error) throw new Error(`Failed to update track: ${error.message}`);
    },

    async deleteTrack(youtubeId: string) {
      const { error } = await client.from("tracks").delete().eq("youtube_id", youtubeId);
      if (error) throw new Error(`Failed to delete track: ${error.message}`);
    },
  };
}
