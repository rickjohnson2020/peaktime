import { describe, expect, it } from "vitest";

import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import type { TrackInsert } from "@/lib/database.types";
import { evaluateVideo, runIngest, type TrackStore, type YouTubeClient } from "@/lib/ingest";
import { parseComboParams, type Combo } from "@/lib/rotation";
import {
  getVideos,
  parseIsoDuration,
  QuotaExceededError,
  searchVideoIds,
  YouTubeApiError,
  type FetchLike,
  type VideoInfo,
} from "@/lib/youtube";

// YouTube API の応答は手で書いた最小限のダミー（実際の応答は保存しない: CLAUDE.md）

const CHECKED_AT = "2026-11-30T03:00:00.000Z";
const techno140: Combo = { band: 140, genre: "techno" };

function video(overrides: Partial<VideoInfo> = {}): VideoInfo {
  return {
    id: "vid-ok",
    title: "Techno Mix 140 BPM",
    description: "",
    channelTitle: "Test Channel",
    duration: "PT1H5M",
    viewCount: 12_000,
    embeddable: true,
    privacyStatus: "public",
    liveBroadcastContent: "none",
    madeForKids: false,
    ...overrides,
  };
}

describe("parseIsoDuration", () => {
  it.each([
    ["PT1H2M3S", 3723],
    ["PT40M", 2400],
    ["PT59S", 59],
    ["PT2H", 7200],
    ["P1DT2H", 93_600],
    ["P0D", 0],
  ])("%s → %i 秒", (iso, sec) => {
    expect(parseIsoDuration(iso)).toBe(sec);
  });

  it.each(["", "P", "PT", "1H", "PT1X", "garbage"])("読めないもの（%s）は null", (iso) => {
    expect(parseIsoDuration(iso)).toBeNull();
  });
});

describe("evaluateVideo（CLAUDE.md の絞り込み条件）", () => {
  it("タイトルに別のジャンルが1つだけ書かれていれば、そのジャンルに付け替える", () => {
    const result = evaluateVideo(video({ title: "Tech House Club Mix 140 BPM" }), techno140, CHECKED_AT);
    expect(result.ok && result.track.genre).toBe("tech-house");
  });

  it("すべての条件を満たせば、保存する行を返す", () => {
    expect(evaluateVideo(video(), techno140, CHECKED_AT)).toEqual({
      ok: true,
      track: {
        youtube_id: "vid-ok",
        title: "Techno Mix 140 BPM",
        channel_title: "Test Channel",
        duration_sec: 3900,
        view_count: 12_000,
        bpm: 140,
        bpm_min: 140,
        bpm_max: 140,
        bpm_source: "title",
        genre: "techno",
        embeddable: true,
        last_checked_at: CHECKED_AT,
      },
    });
  });

  it.each([
    ["非公開・限定公開", { privacyStatus: "unlisted" }, "not_public"],
    ["埋め込み不可", { embeddable: false }, "not_embeddable"],
    ["ライブ配信中", { liveBroadcastContent: "live" }, "live_or_upcoming"],
    ["子ども向け", { madeForKids: true }, "made_for_kids"],
    ["40分未満", { duration: "PT39M59S" }, "too_short"],
    ["長さが読めない", { duration: "" }, "too_short"],
    ["再生回数 1,000 未満", { viewCount: 999 }, "too_few_views"],
    ["再生回数が非公開", { viewCount: null }, "too_few_views"],
    ["BPM が読めない", { title: "Techno Mix", description: "great set" }, "no_bpm"],
    ["BPM 帯から ±4 を超える", { title: "Techno Mix 145 BPM" }, "bpm_out_of_band"],
    ["ジャンル名がどこにもない", { title: "1 Hour Cardio Workout 140 BPM", description: "EDM" }, "genre_mismatch"],
    ["タイトルに別ジャンルが複数", { title: "Trance & Tech House 140 BPM" }, "genre_mismatch"],
  ] as const)("%s → %s", (_label, overrides, reason) => {
    expect(evaluateVideo(video(overrides), techno140, CHECKED_AT)).toEqual({ ok: false, reason });
  });

  it("境界: ちょうど40分・1,000回・±4 は残す", () => {
    const v = video({ duration: "PT40M", viewCount: 1_000, title: "Techno 136 BPM" });
    expect(evaluateVideo(v, techno140, CHECKED_AT).ok).toBe(true);
  });

  it("範囲の BPM は範囲のまま保存し、BPM 帯との距離は範囲で測る（中央が ±4 を超えても残す）", () => {
    // 130〜140 の中央は 135（帯 140 との差は5）だが、範囲の端 140 は帯の中なので距離0
    const result = evaluateVideo(video({ title: "Techno Mix 130-140 BPM" }), techno140, CHECKED_AT);
    expect(result.ok && result.track).toMatchObject({ bpm: 135, bpm_min: 130, bpm_max: 140 });
  });

  it("説明文から読んだ BPM も使い、出どころを記録する", () => {
    const v = video({ title: "Warehouse Session", description: "Dark techno all night. Tempo: 141 BPM" });
    const result = evaluateVideo(v, techno140, CHECKED_AT);
    expect(result.ok && result.track).toMatchObject({ bpm: 141, bpm_source: "description" });
  });
});

/** 偽物の YouTube。検索クエリ → 見つかる ID、ID → 動画情報 */
function fakeYouTube(results: Record<string, string[]>, videos: VideoInfo[], opts: { quotaAfter?: number } = {}) {
  // attempts: 失敗した呼び出しも含めた検索の試行。search: 成功した検索
  const calls = { attempts: 0, search: [] as string[], videos: [] as string[][] };
  const byId = new Map(videos.map((v) => [v.id, v]));
  const client: YouTubeClient = {
    async searchVideoIds(query) {
      calls.attempts++;
      if (opts.quotaAfter !== undefined && calls.search.length >= opts.quotaAfter) throw new QuotaExceededError();
      calls.search.push(query);
      return results[query] ?? [];
    },
    async getVideos(ids) {
      calls.videos.push(ids);
      return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
    },
  };
  return { client, calls };
}

/** 偽物のデータベース。youtube_id が同じ行は上書きしない */
function fakeStore(initial: string[] = []) {
  const rows = new Map<string, TrackInsert>(initial.map((id) => [id, { youtube_id: id, genre: "techno" }]));
  const store: TrackStore = {
    async existingIds(ids) {
      return new Set(ids.filter((id) => rows.has(id)));
    },
    async insertTracks(tracks) {
      let n = 0;
      for (const t of tracks) {
        if (rows.has(t.youtube_id)) continue;
        rows.set(t.youtube_id, t);
        n++;
      }
      return n;
    },
  };
  return { store, rows };
}

const now = () => new Date(CHECKED_AT);

describe("runIngest", () => {
  const videos = [
    video({ id: "a", title: "Techno 140 BPM Mix" }),
    video({ id: "b", title: "Peak Techno 138bpm" }),
    video({ id: "c", title: "Techno Mix", description: "" }), // BPM なし
    video({ id: "d", duration: "PT20M" }), // 短い
    video({ id: "e", title: "Techno 128 BPM" }), // 帯から外れる
  ];
  const results = { "140 bpm techno mix": ["a", "b", "c", "d", "e", "gone"] };

  it("検索 → 新しい ID だけ確認 → 絞り込み → 保存し、件数と捨てた理由を数える", async () => {
    const yt = fakeYouTube(results, videos);
    const db = fakeStore(["b"]); // b は保存済み
    const summary = await runIngest({ combos: [techno140], youtube: yt.client, store: db.store, now });

    expect(yt.calls.videos).toEqual([["a", "c", "d", "e", "gone"]]); // 保存済みの b は確認しない
    expect(summary).toMatchObject({
      combos: 1,
      searches: 1,
      found: 6,
      alreadyStored: 1,
      checked: 4,
      missing: 1, // "gone" は削除された動画
      kept: 1,
      inserted: 1,
      quotaExceeded: false,
    });
    expect(summary.dropped).toMatchObject({ no_bpm: 1, too_short: 1, bpm_out_of_band: 1 });
    expect([...db.rows.keys()].sort()).toEqual(["a", "b"]);
  });

  it("2回実行しても重複しない（2回目は保存済みとして確認もしない）", async () => {
    const db = fakeStore();
    const first = await runIngest({ combos: [techno140], youtube: fakeYouTube(results, videos).client, store: db.store, now });
    const yt2 = fakeYouTube(results, videos);
    const second = await runIngest({ combos: [techno140], youtube: yt2.client, store: db.store, now });

    expect(first.inserted).toBe(2); // a, b
    expect(second.inserted).toBe(0);
    expect(second.alreadyStored).toBe(2);
    expect(db.rows.size).toBe(2);
  });

  it("同じ動画が複数の組み合わせで見つかったら、BPM に近い帯の組み合わせで評価する", async () => {
    const combos: Combo[] = [
      { band: 132, genre: "techno" },
      { band: 140, genre: "hard-techno" },
    ];
    const yt = fakeYouTube(
      { "132 bpm techno mix": ["x"], "140 bpm hard techno mix": ["x"] },
      [video({ id: "x", title: "Hard Techno 141 BPM" })],
    );
    const db = fakeStore();
    const summary = await runIngest({ combos, youtube: yt.client, store: db.store, now });
    expect(summary.kept).toBe(1);
    expect(db.rows.get("x")).toMatchObject({ genre: "hard-techno", bpm: 141 });
  });

  it("50件を超える ID は、videos.list を50件ずつに分けて呼ぶ", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `v${i}`);
    const yt = fakeYouTube({ "140 bpm techno mix": ids }, []);
    await runIngest({ combos: [techno140], youtube: yt.client, store: fakeStore().store, now });
    expect(yt.calls.videos.map((c) => c.length)).toEqual([50, 50, 20]);
  });

  it("クォータを使い切ったら検索を打ち切り、それまでに見つかった分は処理する", async () => {
    const combos: Combo[] = [techno140, { band: 136, genre: "techno" }, { band: 132, genre: "techno" }];
    const yt = fakeYouTube(results, videos, { quotaAfter: 1 });
    const summary = await runIngest({ combos, youtube: yt.client, store: fakeStore().store, now });
    expect(summary).toMatchObject({ searches: 1, quotaExceeded: true, kept: 2 });
    expect(yt.calls.search).toEqual(["140 bpm techno mix"]);
    // 超過を知ったあとは、残りの組み合わせ（3つ目）を試さない
    expect(yt.calls.attempts).toBe(2);
  });

  it("1つの検索が失敗しても、ほかの組み合わせは続ける", async () => {
    const yt = fakeYouTube(results, videos);
    const failing: YouTubeClient = {
      ...yt.client,
      async searchVideoIds(query) {
        if (query.startsWith("136")) throw new YouTubeApiError("backend error", 500, "backendError");
        return yt.client.searchVideoIds(query);
      },
    };
    const combos: Combo[] = [{ band: 136, genre: "techno" }, techno140];
    const summary = await runIngest({ combos, youtube: failing, store: fakeStore().store, now });
    expect(summary).toMatchObject({ searches: 1, failedSearches: 1, kept: 2 });
  });

  it("何も見つからなければ、データベースにもアクセスしない", async () => {
    let touched = false;
    const store: TrackStore = {
      existingIds: async () => {
        touched = true;
        return new Set();
      },
      insertTracks: async () => {
        touched = true;
        return 0;
      },
    };
    const summary = await runIngest({ combos: [techno140], youtube: fakeYouTube({}, []).client, store, now });
    expect(summary.found).toBe(0);
    expect(touched).toBe(false);
  });
});

describe("youtube.ts（偽物の fetch）", () => {
  const ok = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 });

  it("search.list: 条件を付けて呼び、動画の ID を返す", async () => {
    let calledUrl = "";
    const fetchFn: FetchLike = async (url) => {
      calledUrl = url;
      return ok({ items: [{ id: { videoId: "a" } }, { id: { videoId: "b" } }, { id: {} }] });
    };
    expect(await searchVideoIds("140 bpm techno mix", "test-youtube-key", fetchFn)).toEqual(["a", "b"]);
    const params = new URL(calledUrl).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      q: "140 bpm techno mix",
      type: "video",
      videoDuration: "long",
      videoEmbeddable: "true",
      maxResults: "25",
      key: "test-youtube-key",
    });
  });

  it("videos.list: 必要な項目だけを取り出す（再生回数の非公開も扱う）", async () => {
    const fetchFn: FetchLike = async () =>
      ok({
        items: [
          {
            id: "a",
            snippet: { title: "T", description: "D", channelTitle: "C", liveBroadcastContent: "none" },
            contentDetails: { duration: "PT1H" },
            statistics: { viewCount: "12345" },
            status: { embeddable: true, privacyStatus: "public", madeForKids: false },
          },
          // madeForKids がない: 確かめられないので、子ども向けとして扱う（埋め込まない側に倒す）
          { id: "b", snippet: { title: "Hidden views" }, status: { embeddable: false, privacyStatus: "public" } },
        ],
      });
    const [a, b] = await getVideos(["a", "b"], "test-youtube-key", fetchFn);
    expect(a).toEqual({
      id: "a",
      title: "T",
      description: "D",
      channelTitle: "C",
      duration: "PT1H",
      viewCount: 12345,
      embeddable: true,
      privacyStatus: "public",
      liveBroadcastContent: "none",
      madeForKids: false,
    });
    expect(b).toMatchObject({ viewCount: null, embeddable: false, duration: "", madeForKids: true });
  });

  it("videos.list は51件以上を受け付けない", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`);
    await expect(getVideos(ids, "test-youtube-key", async () => ok({}))).rejects.toThrow(RangeError);
  });

  it("クォータ超過は QuotaExceededError にする", async () => {
    const fetchFn: FetchLike = async () =>
      new Response(JSON.stringify({ error: { message: "quota", errors: [{ reason: "quotaExceeded" }] } }), {
        status: 403,
      });
    await expect(searchVideoIds("q", "test-youtube-key", fetchFn)).rejects.toBeInstanceOf(QuotaExceededError);
  });

  it("それ以外のエラーのメッセージに、API キーを含めない", async () => {
    const fetchFn: FetchLike = async () =>
      new Response(JSON.stringify({ error: { message: "Bad Request", errors: [{ reason: "badRequest" }] } }), {
        status: 400,
      });
    const error = await searchVideoIds("q", "test-youtube-key", fetchFn).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(YouTubeApiError);
    expect(String((error as Error).message)).not.toContain("test-youtube-key");
    expect(error).toMatchObject({ status: 400, reason: "badRequest" });
  });
});

describe("isAuthorizedCronRequest", () => {
  it("Bearer + CRON_SECRET が一致すれば許可", () => {
    expect(isAuthorizedCronRequest("Bearer test-cron-secret", "test-cron-secret")).toBe(true);
  });

  it.each([
    ["ヘッダーなし", null, "test-cron-secret"],
    ["値が違う", "Bearer wrong", "test-cron-secret"],
    ["Bearer がない", "test-cron-secret", "test-cron-secret"],
    ["CRON_SECRET が未設定", "Bearer ", undefined],
    ["CRON_SECRET が空", "Bearer ", ""],
  ])("拒否: %s", (_label, header, secret) => {
    expect(isAuthorizedCronRequest(header, secret)).toBe(false);
  });
});

describe("parseComboParams（手動実行）", () => {
  it("どちらもなければ null（その日のローテーションを使う）", () => {
    expect(parseComboParams(null, null)).toBeNull();
  });

  it("正しい組み合わせを返す", () => {
    expect(parseComboParams("140", "techno")).toEqual({ band: 140, genre: "techno" });
  });

  it.each([
    ["139", "techno"],
    ["140", "dubstep"],
    ["140", null],
    [null, "techno"],
    ["abc", "techno"],
  ])("不正（band=%s, genre=%s）は RangeError", (band, genre) => {
    expect(() => parseComboParams(band, genre)).toThrow(RangeError);
  });
});
