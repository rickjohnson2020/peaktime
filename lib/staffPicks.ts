// Staff picks（手動キュレーション）の入力の検証と、保存する行の組み立て（純粋関数）。
// CLAUDE.md「手動キュレーション」: data/staff-picks.json（youtube_id, bpm, genre）を読み、
// bpm_source='manual', is_staff_pick=true として保存する。

import { BPM_MAX, BPM_MIN } from "./bpm";
import { GENRES, type Genre, type TrackInsert } from "./database.types";
import { healthUpdate } from "./health";
import type { VideoInfo } from "./youtube";

export type StaffPick = { youtube_id: string; bpm: number; genre: Genre };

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
    const bpm = e.bpm;
    if (typeof bpm !== "number" || !Number.isInteger(bpm) || bpm < BPM_MIN || bpm > BPM_MAX) {
      errors.push(`${where}: bpm must be an integer from ${BPM_MIN} to ${BPM_MAX}`);
    }
    if (!GENRES.includes(e.genre as Genre)) errors.push(`${where}: genre must be one of ${GENRES.join(", ")}`);
    if (id && seen.has(id)) errors.push(`${where}: duplicate youtube_id ${id}`);

    if (id && typeof bpm === "number" && GENRES.includes(e.genre as Genre)) {
      seen.add(id);
      picks.push({ youtube_id: id, bpm, genre: e.genre as Genre });
    }
  });

  return errors.length > 0 ? { errors } : { picks };
}

/**
 * 保存する行を作る。BPM とジャンルは手で決めた値を使い、タイトルなどは videos.list の結果で埋める。
 * 再生できない動画も保存はする（embeddable=false になるので表示されない）。警告は呼び出し側で出す。
 * is_hidden は含めない（既存の行の非表示の設定を上書きしない）。
 */
export function staffPickRow(pick: StaffPick, video: VideoInfo | undefined, checkedAt: string): TrackInsert {
  return {
    ...healthUpdate(video, checkedAt),
    youtube_id: pick.youtube_id,
    bpm: pick.bpm,
    bpm_source: "manual",
    genre: pick.genre,
    is_staff_pick: true,
  };
}
