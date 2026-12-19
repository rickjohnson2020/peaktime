// Staff picks（手動キュレーション）の入力の検証と、保存する行の組み立て（純粋関数）。
// CLAUDE.md「手動キュレーション」: data/staff-picks.json（youtube_id, bpm, genre, tags）を読み、
// bpm_source='manual', is_staff_pick=true として保存する。
// bpm は 140 のような1つの値か、[147, 155] のような範囲（セット全体で測った値でよい）。

import { BPM_MAX, BPM_MIN } from "./bpm";
import { GENRES, type Genre, type TrackInsert } from "./database.types";
import { healthUpdate } from "./health";
import { isTag, TAGS, type Tag } from "./tags";
import type { VideoInfo } from "./youtube";

/** Staff picks の BPM の範囲の幅の上限（CLAUDE.md） */
export const MAX_STAFF_PICK_SPAN = 20;

export type StaffPick = { youtube_id: string; bpmMin: number; bpmMax: number; genre: Genre; tags: Tag[] };

function isBpm(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= BPM_MIN && value <= BPM_MAX;
}

/** 140 / [147, 155] を [下端, 上端] にする。不正なら null */
function parseBpmField(value: unknown): [number, number] | null {
  if (isBpm(value)) return [value, value];
  if (Array.isArray(value) && value.length === 2 && isBpm(value[0]) && isBpm(value[1])) {
    const [lo, hi] = value[0] <= value[1] ? [value[0], value[1]] : [value[1], value[0]];
    return hi - lo <= MAX_STAFF_PICK_SPAN ? [lo, hi] : null;
  }
  return null;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * youtube_id 欄には、ID そのものか YouTube の URL を書ける（URL から ID を取り出す）。
 * 対応: youtube.com/watch?v=ID、youtu.be/ID、youtube.com/live/ID、youtube.com/embed/ID
 */
export function normalizeVideoId(input: string): string | null {
  const text = input.trim();
  if (VIDEO_ID.test(text)) return text;
  try {
    const url = new URL(text);
    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.slice(1);
    else if (host === "youtube.com") {
      id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)/)?.[1] ?? null;
    }
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** JSON の中身を検証する。1件でも不正があれば、どの行が何で不正かをすべて返す（一部だけ保存しない） */
export function parseStaffPicks(raw: unknown): { picks: StaffPick[] } | { errors: string[] } {
  if (!Array.isArray(raw)) return { errors: ["staff-picks.json must be an array"] };

  const errors: string[] = [];
  const picks: StaffPick[] = [];
  const seen = new Set<string>();

  raw.forEach((entry: unknown, i) => {
    const where = `#${i + 1}`;
    if (typeof entry !== "object" || entry === null) {
      errors.push(`${where}: must be an object`);
      return;
    }
    const e = entry as Record<string, unknown>;
    const id = typeof e.youtube_id === "string" ? normalizeVideoId(e.youtube_id) : null;
    if (!id) errors.push(`${where}: youtube_id must be a video id or YouTube URL`);
    const range = parseBpmField(e.bpm);
    if (!range) {
      errors.push(
        `${where}: bpm must be an integer from ${BPM_MIN} to ${BPM_MAX}, or [min, max] at most ${MAX_STAFF_PICK_SPAN} apart`,
      );
    }
    const genreOk = GENRES.includes(e.genre as Genre);
    if (!genreOk) errors.push(`${where}: genre must be one of ${GENRES.join(", ")}`);
    const tags = e.tags ?? [];
    const tagsOk = Array.isArray(tags) && tags.every(isTag);
    if (!tagsOk) errors.push(`${where}: tags must be an array of: ${TAGS.join(", ")}`);
    if (id && seen.has(id)) errors.push(`${where}: duplicate youtube_id ${id}`);

    if (id && range && genreOk && tagsOk) {
      seen.add(id);
      picks.push({
        youtube_id: id,
        bpmMin: range[0],
        bpmMax: range[1],
        genre: e.genre as Genre,
        tags: [...new Set(tags as Tag[])],
      });
    }
  });

  return errors.length > 0 ? { errors } : { picks };
}

/**
 * 保存する行を作る。BPM（範囲と、その中央の代表値）・ジャンル・タグは手で決めた値を使い、
 * タイトルなどは videos.list の結果で埋める。
 * 再生できない動画も保存はする（embeddable=false になるので表示されない）。警告は呼び出し側で出す。
 * is_hidden は含めない（既存の行の非表示の設定を上書きしない）。
 */
export function staffPickRow(pick: StaffPick, video: VideoInfo | undefined, checkedAt: string): TrackInsert {
  // 見つからない動画（ID の間違い・削除済み）も、再生できない行として保存する。次の死活チェックで行ごと消える
  const fromYouTube = video
    ? healthUpdate(video, checkedAt)
    : { embeddable: false, title: null, channel_title: null, duration_sec: null, view_count: null, last_checked_at: checkedAt };
  return {
    ...fromYouTube,
    youtube_id: pick.youtube_id,
    bpm: Math.round((pick.bpmMin + pick.bpmMax) / 2),
    bpm_min: pick.bpmMin,
    bpm_max: pick.bpmMax,
    bpm_source: "manual",
    genre: pick.genre,
    tags: pick.tags,
    is_staff_pick: true,
  };
}
