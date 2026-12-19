// 死活チェックジョブの中身（CLAUDE.md「死活チェック」）。
// last_checked_at が古い順に videos.list で再確認し、すべての曲を30日以内に再確認する。
// YouTube API のポリシー: 保存した API データは30日以内に更新するか削除する。
//
// YouTube とデータベースは引数で受け取る（テストでは偽物を渡す）。

import type { TrackUpdate } from "./database.types";
import type { YouTubeClient } from "./ingest";
import { parseIsoDuration, QuotaExceededError, type VideoInfo } from "./youtube";

/** 何日で全件を回るか（ポリシーの30日より短くして、失敗した日があっても間に合うようにする） */
export const HEALTH_CYCLE_DAYS = 25;
/** 1日に確認する最低件数（曲が少ないうちも、少しずつではなくまとめて確認する） */
export const HEALTH_MIN_PER_DAY = 50;

/** 1日に確認する件数: 全件を HEALTH_CYCLE_DAYS 日で回れる数（最低 HEALTH_MIN_PER_DAY） */
export function healthBatchSize(totalTracks: number): number {
  return Math.max(HEALTH_MIN_PER_DAY, Math.ceil(totalTracks / HEALTH_CYCLE_DAYS));
}

/**
 * 再確認できた動画の、行の更新内容を作る。
 * - 再生できる（公開・埋め込み可・子ども向けでない）: 取得した情報で更新し、embeddable = true
 * - 公開だが埋め込み不可・非公開・ライブ中・子ども向けなど: 情報は更新し、embeddable = false
 * 削除された動画（videos.list の結果に含まれない）は、ここでは扱わず行ごと消す（runHealthCheck）。
 * BPM・ジャンル・Staff picks・非表示の設定には触れない。
 */
export function healthUpdate(video: VideoInfo, checkedAt: string): TrackUpdate {
  const playable =
    video.privacyStatus === "public" &&
    video.embeddable &&
    video.liveBroadcastContent === "none" &&
    !video.madeForKids;
  return {
    embeddable: playable,
    title: video.title,
    channel_title: video.channelTitle,
    duration_sec: parseIsoDuration(video.duration),
    view_count: video.viewCount,
    last_checked_at: checkedAt,
  };
}

/** 死活チェックが使うデータベースの操作 */
export type HealthStore = {
  countTracks: () => Promise<number>;
  /** last_checked_at が古い順（未確認が先頭）に youtube_id を取る */
  oldestTrackIds: (limit: number) => Promise<string[]>;
  updateTrack: (youtubeId: string, update: TrackUpdate) => Promise<void>;
  /** 削除された動画の行を消す（更新できない API データを持ち続けないため） */
  deleteTrack: (youtubeId: string) => Promise<void>;
};

export type HealthSummary = {
  total: number;
  batchSize: number;
  checked: number;
  playable: number;
  /** 埋め込み不可・非公開などになった */
  unplayable: number;
  /** 削除された（行ごと消した） */
  missing: number;
  failedUpdates: number;
  quotaExceeded: boolean;
};

export async function runHealthCheck(deps: {
  youtube: Pick<YouTubeClient, "getVideos">;
  store: HealthStore;
  now: () => Date;
  log?: (message: string, data?: unknown) => void;
}): Promise<HealthSummary> {
  const { youtube, store, now, log = () => {} } = deps;
  const total = await store.countTracks();
  const batchSize = healthBatchSize(total);
  const summary: HealthSummary = {
    total,
    batchSize,
    checked: 0,
    playable: 0,
    unplayable: 0,
    missing: 0,
    failedUpdates: 0,
    quotaExceeded: false,
  };

  const ids = total === 0 ? [] : await store.oldestTrackIds(batchSize);
  const checkedAt = now().toISOString();

  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    let videos: VideoInfo[];
    try {
      videos = await youtube.getVideos(chunk);
    } catch (error) {
      // 確認できなかった分は last_checked_at を更新しない（次回、古い順で先に回ってくる）
      log("videos.list failed", { count: chunk.length, error: String(error) });
      if (error instanceof QuotaExceededError) {
        summary.quotaExceeded = true;
        break;
      }
      continue;
    }

    const byId = new Map(videos.map((v) => [v.id, v]));
    for (const id of chunk) {
      const video = byId.get(id);
      // 削除された動画は、更新も確認もできない。YouTube API の規約（保存した API データは
      // 30日以内に更新するか削除する）に沿って、BPM などの自前の情報ごと行を消す
      const update = video ? healthUpdate(video, checkedAt) : null;
      try {
        if (update) await store.updateTrack(id, update);
        else await store.deleteTrack(id);
      } catch (error) {
        summary.failedUpdates++;
        log(update ? "update failed" : "delete failed", { id, error: String(error) });
        continue;
      }
      summary.checked++;
      if (!update) summary.missing++;
      else if (update.embeddable) summary.playable++;
      else summary.unplayable++;
    }
  }

  log("health check finished", summary);
  return summary;
}
