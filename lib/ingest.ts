// 取り込みジョブの中身（CLAUDE.md「取り込みジョブ」）。
// YouTube と データベースは引数で受け取り、ここでは呼ばない（テストでは偽物を渡す）。
//
// 流れ: 組み合わせごとに検索 → まだ保存していない ID だけ videos.list（50件ずつ）
//       → 条件で絞り込み → まとめて保存（既存の行は上書きしない）

import { bpmDistance, parseBpm } from "./bpm";
import type { TrackInsert } from "./database.types";
import { resolveGenre } from "./genre";
import { searchQuery, type Combo } from "./rotation";
import { parseIsoDuration, QuotaExceededError, type VideoInfo } from "./youtube";

/** 絞り込みの条件（CLAUDE.md） */
export const INGEST_RULES = {
  minDurationSec: 40 * 60,
  /** 2026-11 に 5,000 から下げた（CLAUDE.md「取り込みジョブ」に理由） */
  minViews: 1_000,
  /** 検索した BPM 帯と、読み取った BPM の範囲との距離の上限（範囲の中なら0） */
  maxBandDistance: 4,
} as const;

export type DropReason =
  | "not_public"
  | "not_embeddable"
  | "live_or_upcoming"
  /** 子ども向け（YouTube API の規約で追跡を止める必要があるので、Peaktime では使わない） */
  | "made_for_kids"
  | "too_short"
  | "too_few_views"
  | "no_bpm"
  | "bpm_out_of_band"
  /** タイトル・説明文にジャンル名がない、またはどのジャンルか決められない */
  | "genre_mismatch";

export type Evaluation = { ok: true; track: TrackInsert } | { ok: false; reason: DropReason };

/**
 * 1本の動画を、検索した組み合わせに対して評価する。
 * 同じ動画が複数の組み合わせで見つかった場合は、呼び出し側が BPM の近い組み合わせを選んで渡す。
 */
export function evaluateVideo(video: VideoInfo, combo: Combo, checkedAt: string): Evaluation {
  if (video.privacyStatus !== "public") return { ok: false, reason: "not_public" };
  if (!video.embeddable) return { ok: false, reason: "not_embeddable" };
  if (video.liveBroadcastContent !== "none") return { ok: false, reason: "live_or_upcoming" };
  if (video.madeForKids) return { ok: false, reason: "made_for_kids" };

  const durationSec = parseIsoDuration(video.duration);
  if (durationSec === null || durationSec < INGEST_RULES.minDurationSec) return { ok: false, reason: "too_short" };

  if (video.viewCount === null || video.viewCount < INGEST_RULES.minViews) {
    return { ok: false, reason: "too_few_views" };
  }

  const parsed = parseBpm(video.title, video.description);
  if (!parsed) return { ok: false, reason: "no_bpm" };
  if (bpmDistance(combo.band, parsed.min, parsed.max) > INGEST_RULES.maxBandDistance) {
    return { ok: false, reason: "bpm_out_of_band" };
  }

  // 検索したジャンルをそのまま使わず、書かれているジャンル名で確かめる（必要なら付け替える）
  const genre = resolveGenre(video.title, video.description, combo.genre);
  if (!genre.ok) return { ok: false, reason: "genre_mismatch" };

  return {
    ok: true,
    track: {
      youtube_id: video.id,
      title: video.title,
      channel_title: video.channelTitle,
      duration_sec: durationSec,
      view_count: video.viewCount,
      bpm: parsed.bpm,
      bpm_min: parsed.min,
      bpm_max: parsed.max,
      bpm_source: parsed.source,
      genre: genre.genre,
      embeddable: true,
      // videos.list で今確かめたので、確認済みの時刻を入れる（死活チェックの順番に使う）
      last_checked_at: checkedAt,
    },
  };
}

/** 取り込みジョブが使う YouTube の操作 */
export type YouTubeClient = {
  searchVideoIds: (query: string) => Promise<string[]>;
  getVideos: (ids: string[]) => Promise<VideoInfo[]>;
};

/** 取り込みジョブが使うデータベースの操作 */
export type TrackStore = {
  /** 渡した ID のうち、すでに保存されているもの */
  existingIds: (ids: string[]) => Promise<Set<string>>;
  /** 保存する。同じ youtube_id の行がすでにあれば何もしない（Staff picks や非表示の設定を上書きしない） */
  insertTracks: (tracks: TrackInsert[]) => Promise<number>;
};

export type IngestSummary = {
  combos: number;
  /** 実行できた検索の回数 */
  searches: number;
  failedSearches: number;
  /** 検索で見つかった動画（重複を除く） */
  found: number;
  alreadyStored: number;
  /** videos.list で確かめた動画 */
  checked: number;
  /** 削除などで videos.list の結果に含まれなかった動画 */
  missing: number;
  kept: number;
  inserted: number;
  dropped: Record<DropReason, number>;
  quotaExceeded: boolean;
};

function emptyDropped(): Record<DropReason, number> {
  return {
    not_public: 0,
    made_for_kids: 0,
    not_embeddable: 0,
    live_or_upcoming: 0,
    too_short: 0,
    too_few_views: 0,
    no_bpm: 0,
    bpm_out_of_band: 0,
    genre_mismatch: 0,
  };
}

/** 同じ動画が複数の組み合わせで見つかったとき、読み取った BPM（範囲の中央）に一番近い帯の組み合わせを選ぶ */
function bestCombo(video: VideoInfo, combos: Combo[]): Combo {
  const bpm = parseBpm(video.title, video.description)?.bpm;
  if (bpm === undefined) return combos[0];
  return combos.reduce((best, c) => (Math.abs(c.band - bpm) < Math.abs(best.band - bpm) ? c : best));
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

export async function runIngest(deps: {
  combos: Combo[];
  youtube: YouTubeClient;
  store: TrackStore;
  now: () => Date;
  log?: (message: string, data?: unknown) => void;
}): Promise<IngestSummary> {
  const { combos, youtube, store, now, log = () => {} } = deps;
  const summary: IngestSummary = {
    combos: combos.length,
    searches: 0,
    failedSearches: 0,
    found: 0,
    alreadyStored: 0,
    checked: 0,
    missing: 0,
    kept: 0,
    inserted: 0,
    dropped: emptyDropped(),
    quotaExceeded: false,
  };

  // 1. 検索（見つかった ID → それを見つけた組み合わせ）
  const foundBy = new Map<string, Combo[]>();
  for (const combo of combos) {
    try {
      const ids = await youtube.searchVideoIds(searchQuery(combo));
      summary.searches++;
      for (const id of ids) foundBy.set(id, [...(foundBy.get(id) ?? []), combo]);
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        // これ以上検索しても失敗するので打ち切る。見つかった分は処理する
        summary.quotaExceeded = true;
        log("quota exceeded during search; stopping searches", { searches: summary.searches });
        break;
      }
      summary.failedSearches++;
      log("search failed", { query: searchQuery(combo), error: String(error) });
    }
  }
  summary.found = foundBy.size;

  // 2. まだ保存していない ID だけを確かめる（保存済みの動画の更新は死活チェックの役目）
  const allIds = [...foundBy.keys()];
  const existing = allIds.length === 0 ? new Set<string>() : await store.existingIds(allIds);
  summary.alreadyStored = existing.size;
  const newIds = allIds.filter((id) => !existing.has(id));

  // 3. videos.list（50件ずつ）→ 絞り込み
  const checkedAt = now().toISOString();
  const keep: TrackInsert[] = [];
  for (const ids of chunk(newIds, 50)) {
    let videos: VideoInfo[];
    try {
      videos = await youtube.getVideos(ids);
    } catch (error) {
      if (error instanceof QuotaExceededError) summary.quotaExceeded = true;
      log("videos.list failed", { count: ids.length, error: String(error) });
      if (error instanceof QuotaExceededError) break;
      continue;
    }
    summary.checked += videos.length;
    summary.missing += ids.length - videos.length;

    for (const video of videos) {
      const result = evaluateVideo(video, bestCombo(video, foundBy.get(video.id) ?? []), checkedAt);
      if (result.ok) keep.push(result.track);
      else summary.dropped[result.reason]++;
    }
  }
  summary.kept = keep.length;

  // 4. 保存（同じ ID があれば何もしない = 何度実行しても重複しない）
  summary.inserted = keep.length === 0 ? 0 : await store.insertTracks(keep);
  log("ingest finished", summary);
  return summary;
}
