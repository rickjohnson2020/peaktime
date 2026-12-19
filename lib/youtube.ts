// YouTube Data API v3 の呼び出し（サーバー専用。CLAUDE.md: ブラウザからは絶対に呼ばない）。
// API キーはこのファイルの外に出さない。fetch は差し替えられるようにして、テストでは偽物を使う。
import "server-only";

const API_BASE = "https://www.googleapis.com/youtube/v3";

/** videos.list から取り出す、取り込みに必要な項目だけの形 */
export type VideoInfo = {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  /** contentDetails.duration（ISO 8601、例: "PT1H2M3S"） */
  duration: string;
  viewCount: number | null;
  embeddable: boolean;
  privacyStatus: string;
  /** "none" / "live" / "upcoming" */
  liveBroadcastContent: string;
  /**
   * 子ども向け（status.madeForKids）。YouTube API の規約（Developer Policies III.E.4.j）で、
   * 埋め込む動画ごとに確かめ、子ども向けなら追跡を止める必要がある。Peaktime は子ども向けの動画を使わない
   */
  madeForKids: boolean;
};

/** 1日のクォータを使い切った（これ以上の呼び出しは無駄なので、取り込みを打ち切る） */
export class QuotaExceededError extends Error {
  constructor(message = "YouTube Data API quota exceeded") {
    super(message);
    this.name = "QuotaExceededError";
  }
}

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string | null,
  ) {
    super(message);
    this.name = "YouTubeApiError";
  }
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const QUOTA_REASONS = new Set(["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"]);

async function callApi(
  path: string,
  params: Record<string, string>,
  apiKey: string,
  fetchFn: FetchLike,
): Promise<unknown> {
  const url = `${API_BASE}/${path}?${new URLSearchParams({ ...params, key: apiKey })}`;
  const res = await fetchFn(url, { cache: "no-store" });
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body;

  // エラーの理由は error.errors[0].reason に入っている
  const error = (body as { error?: { message?: string; errors?: { reason?: string }[] } } | null)?.error;
  const reason = error?.errors?.[0]?.reason ?? null;
  if (reason && QUOTA_REASONS.has(reason)) throw new QuotaExceededError();
  // メッセージに API キーが入らないよう、URL は含めない
  throw new YouTubeApiError(error?.message ?? `YouTube API error ${res.status}`, res.status, reason);
}

/** search.list（100ユニット）。見つかった動画の ID を返す */
export async function searchVideoIds(
  query: string,
  apiKey: string,
  fetchFn: FetchLike = fetch,
): Promise<string[]> {
  const body = (await callApi(
    "search",
    {
      part: "id",
      q: query,
      type: "video",
      videoDuration: "long", // 20分以上（40分以上かは videos.list の長さで確かめる）
      videoEmbeddable: "true",
      maxResults: "25",
    },
    apiKey,
    fetchFn,
  )) as { items?: { id?: { videoId?: string } }[] };
  return (body.items ?? []).flatMap((item) => (item.id?.videoId ? [item.id.videoId] : []));
}

/** videos.list（1回1ユニット、50件まで）。削除された動画は結果に含まれない */
export async function getVideos(
  ids: string[],
  apiKey: string,
  fetchFn: FetchLike = fetch,
): Promise<VideoInfo[]> {
  if (ids.length === 0) return [];
  if (ids.length > 50) throw new RangeError("videos.list accepts at most 50 ids");

  const body = (await callApi(
    "videos",
    { part: "contentDetails,statistics,status,snippet", id: ids.join(","), maxResults: "50" },
    apiKey,
    fetchFn,
  )) as { items?: RawVideo[] };

  return (body.items ?? []).map(toVideoInfo);
}

type RawVideo = {
  id: string;
  snippet?: { title?: string; description?: string; channelTitle?: string; liveBroadcastContent?: string };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string };
  status?: { embeddable?: boolean; privacyStatus?: string; madeForKids?: boolean };
};

function toVideoInfo(v: RawVideo): VideoInfo {
  const views = v.statistics?.viewCount;
  return {
    id: v.id,
    title: v.snippet?.title ?? "",
    description: v.snippet?.description ?? "",
    channelTitle: v.snippet?.channelTitle ?? "",
    duration: v.contentDetails?.duration ?? "",
    // 再生回数を非公開にしている動画もある
    viewCount: views === undefined ? null : Number(views),
    embeddable: v.status?.embeddable === true,
    privacyStatus: v.status?.privacyStatus ?? "",
    liveBroadcastContent: v.snippet?.liveBroadcastContent ?? "none",
    // 項目がないときも使わない側に倒す（子ども向けかどうか確かめられない動画は埋め込まない）
    madeForKids: v.status?.madeForKids !== false,
  };
}

/** ISO 8601 の長さ（"PT1H2M3S"、"P1DT2H" など）を秒にする。読めなければ null */
export function parseIsoDuration(iso: string): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m || iso === "P" || iso.endsWith("T")) return null;
  const [, d, h, min, s] = m.map((x) => (x === undefined ? 0 : Number(x)));
  return d * 86_400 + h * 3_600 + min * 60 + s;
}
