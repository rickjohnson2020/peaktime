import { describe, expect, it } from "vitest";

import type { TrackUpdate } from "@/lib/database.types";
import {
  HEALTH_CYCLE_DAYS,
  HEALTH_MIN_PER_DAY,
  healthBatchSize,
  healthUpdate,
  runHealthCheck,
  type HealthStore,
} from "@/lib/health";
import { QuotaExceededError, type VideoInfo } from "@/lib/youtube";

const CHECKED_AT = "2026-12-01T03:30:00.000Z";
const now = () => new Date(CHECKED_AT);

function video(id: string, overrides: Partial<VideoInfo> = {}): VideoInfo {
  return {
    id,
    title: `Techno 140 BPM (${id})`,
    description: "",
    channelTitle: "New Channel Name",
    duration: "PT1H",
    viewCount: 20_000,
    embeddable: true,
    privacyStatus: "public",
    liveBroadcastContent: "none",
    madeForKids: false,
    ...overrides,
  };
}

describe("healthBatchSize（すべての曲を30日以内に再確認する）", () => {
  it("曲が少ないうちは最低件数", () => {
    expect(healthBatchSize(0)).toBe(HEALTH_MIN_PER_DAY);
    expect(healthBatchSize(105)).toBe(HEALTH_MIN_PER_DAY);
  });

  it("曲が多ければ、全件を HEALTH_CYCLE_DAYS 日で回れる数", () => {
    expect(healthBatchSize(10_000)).toBe(400);
    expect(healthBatchSize(10_001)).toBe(401);
  });

  it("毎日 batch 件ずつ古い順に確認すれば、どの件数でも30日以内に全件を回る", () => {
    expect(HEALTH_CYCLE_DAYS).toBeLessThan(30);
    for (const total of [0, 1, 49, 50, 1_249, 1_250, 1_251, 9_999, 123_457]) {
      const days = total === 0 ? 0 : Math.ceil(total / healthBatchSize(total));
      expect(days, `total=${total}`).toBeLessThanOrEqual(HEALTH_CYCLE_DAYS);
    }
  });
});

describe("healthUpdate", () => {
  it("再生できる動画は、最新の情報で更新して embeddable = true", () => {
    expect(healthUpdate(video("a", { viewCount: 30_000, duration: "PT1H30M" }), CHECKED_AT)).toEqual({
      embeddable: true,
      title: "Techno 140 BPM (a)",
      channel_title: "New Channel Name",
      duration_sec: 5400,
      view_count: 30_000,
      last_checked_at: CHECKED_AT,
    });
  });

  it.each([
    ["埋め込み不可", { embeddable: false }],
    ["非公開", { privacyStatus: "private" }],
    ["限定公開", { privacyStatus: "unlisted" }],
    ["ライブ配信中", { liveBroadcastContent: "live" }],
    ["子ども向け（YouTube API の規約で追跡を止める必要があるので使わない）", { madeForKids: true }],
  ])("%s になったら、情報は更新して embeddable = false", (_label, overrides) => {
    const update = healthUpdate(video("a", overrides), CHECKED_AT);
    expect(update).toMatchObject({ embeddable: false, title: "Techno 140 BPM (a)", last_checked_at: CHECKED_AT });
  });

  it("BPM・ジャンル・Staff picks・非表示の設定には触れない", () => {
    for (const update of [healthUpdate(video("a"), CHECKED_AT), healthUpdate(video("b", { madeForKids: true }), CHECKED_AT)]) {
      for (const key of ["bpm", "bpm_source", "genre", "is_staff_pick", "is_hidden"]) {
        expect(update).not.toHaveProperty(key);
      }
    }
  });
});

/** 偽物のデータベース: 確認の古い順に並んだ ID */
function fakeStore(ids: string[], opts: { failUpdateFor?: string } = {}) {
  const updates = new Map<string, TrackUpdate>();
  const deleted: string[] = [];
  const requestedLimits: number[] = [];
  const store: HealthStore = {
    countTracks: async () => ids.length,
    oldestTrackIds: async (limit) => {
      requestedLimits.push(limit);
      return ids.slice(0, limit);
    },
    updateTrack: async (id, update) => {
      if (id === opts.failUpdateFor) throw new Error("db down");
      updates.set(id, update);
    },
    deleteTrack: async (id) => {
      if (id === opts.failUpdateFor) throw new Error("db down");
      deleted.push(id);
    },
  };
  return { store, updates, deleted, requestedLimits };
}

describe("runHealthCheck", () => {
  it("古い順に batch 件を確認し、結果ごとに数える", async () => {
    const db = fakeStore(["ok1", "ok2", "blocked", "gone"]);
    const calls: string[][] = [];
    const summary = await runHealthCheck({
      youtube: {
        getVideos: async (ids) => {
          calls.push(ids);
          return [video("ok1"), video("ok2"), video("blocked", { embeddable: false })];
        },
      },
      store: db.store,
      now,
    });

    expect(db.requestedLimits).toEqual([HEALTH_MIN_PER_DAY]);
    expect(calls).toEqual([["ok1", "ok2", "blocked", "gone"]]);
    expect(summary).toEqual({
      total: 4,
      batchSize: HEALTH_MIN_PER_DAY,
      checked: 4,
      playable: 2,
      unplayable: 1,
      missing: 1,
      failedUpdates: 0,
      quotaExceeded: false,
    });
    // 削除された動画は、更新せずに行ごと消す（更新できない API データを持ち続けない: 30日ルール）
    expect(db.deleted).toEqual(["gone"]);
    expect(db.updates.has("gone")).toBe(false);
    expect([...db.updates.values()].every((u) => u.last_checked_at === CHECKED_AT)).toBe(true);
  });

  it("videos.list は50件ずつに分けて呼ぶ", async () => {
    const ids = Array.from({ length: 1_300 }, (_, i) => `v${i}`);
    const sizes: number[] = [];
    await runHealthCheck({
      youtube: {
        getVideos: async (chunk) => {
          sizes.push(chunk.length);
          return chunk.map((id) => video(id));
        },
      },
      store: fakeStore(ids).store,
      now,
    });
    // 1,300件 → 1日 52件（25日で回る数）→ 50 + 2
    expect(sizes).toEqual([50, 2]);
  });

  it("クォータを使い切ったら打ち切り、確認できなかった曲は更新しない（次回、先に回る）", async () => {
    const ids = Array.from({ length: 2_500 }, (_, i) => `v${i}`); // 1日100件 → 50 + 50
    const db = fakeStore(ids);
    let call = 0;
    const summary = await runHealthCheck({
      youtube: {
        getVideos: async (chunk) => {
          if (++call === 2) throw new QuotaExceededError();
          return chunk.map((id) => video(id));
        },
      },
      store: db.store,
      now,
    });
    expect(summary).toMatchObject({ checked: 50, quotaExceeded: true });
    expect(db.updates.has("v49")).toBe(true);
    expect(db.updates.has("v50")).toBe(false);
  });

  it("1件の更新に失敗しても、ほかは続ける", async () => {
    const db = fakeStore(["a", "b", "c"], { failUpdateFor: "b" });
    const summary = await runHealthCheck({
      youtube: { getVideos: async (ids) => ids.map((id) => video(id)) },
      store: db.store,
      now,
    });
    expect(summary).toMatchObject({ checked: 2, failedUpdates: 1 });
    expect([...db.updates.keys()]).toEqual(["a", "c"]);
  });

  it("曲がなければ、YouTube もデータベースの一覧も呼ばない", async () => {
    const db = fakeStore([]);
    let called = false;
    const summary = await runHealthCheck({
      youtube: {
        getVideos: async () => {
          called = true;
          return [];
        },
      },
      store: db.store,
      now,
    });
    expect(summary.checked).toBe(0);
    expect(called).toBe(false);
    expect(db.requestedLimits).toEqual([]);
  });
});
