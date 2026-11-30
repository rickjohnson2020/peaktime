import { describe, expect, it } from "vitest";

import {
  collectCandidates,
  MAX_TRACKS,
  parseTracksQuery,
  selectTracks,
  type CandidateTrack,
  type TracksQuery,
} from "@/lib/trackQuery";

let seq = 0;
/** 11文字のダミー ID を作る */
function id(): string {
  return `vid${String(seq++).padStart(8, "0")}`;
}
/** 範囲を指定しなければ、上下とも bpm（1つの値） */
function track(bpm: number, overrides: Partial<CandidateTrack> = {}): CandidateTrack {
  return {
    youtube_id: id(),
    title: `Mix ${bpm}`,
    channel_title: "Channel",
    duration_sec: 3600,
    bpm,
    bpm_min: bpm,
    bpm_max: bpm,
    genre: "techno",
    is_staff_pick: false,
    view_count: 10_000,
    ...overrides,
  };
}
const query = (bpm: number, exclude: string[] = []): TracksQuery => ({ bpm, genre: "techno", exclude: new Set(exclude) });

describe("parseTracksQuery", () => {
  const parse = (qs: string) => parseTracksQuery(new URLSearchParams(qs));

  it("正しいパラメータを読む", () => {
    const r = parse("bpm=140&genre=techno&exclude=vid00000001, vid00000002");
    expect(r.ok && r.query).toEqual({
      bpm: 140,
      genre: "techno",
      exclude: new Set(["vid00000001", "vid00000002"]),
    });
  });

  it("exclude は省略できる", () => {
    const r = parse("bpm=128&genre=house");
    expect(r.ok && r.query.exclude.size).toBe(0);
  });

  it.each([
    ["bpm なし", "genre=techno"],
    ["bpm が空", "bpm=&genre=techno"],
    ["bpm が小数", "bpm=140.5&genre=techno"],
    ["bpm が範囲外", "bpm=300&genre=techno"],
    ["genre なし", "bpm=140"],
    ["知らない genre", "bpm=140&genre=dubstep"],
    ["exclude の形が違う", "bpm=140&genre=techno&exclude=not-an-id"],
    ["exclude が多すぎる", `bpm=140&genre=techno&exclude=${Array.from({ length: 101 }, () => "vid00000001").join(",")}`],
  ])("拒否: %s", (_label, qs) => {
    expect(parse(qs).ok).toBe(false);
  });
});

describe("selectTracks", () => {
  it("±4 の中では Staff picks → 距離が近い順 → 再生回数の多い順", () => {
    const far = track(144, { view_count: 900_000 });
    const near = track(140, { view_count: 2_000 });
    const nearPopular = track(141, { view_count: 50_000 });
    const nearLessPopular = track(139, { view_count: 5_000 });
    const staff = track(143, { is_staff_pick: true, view_count: 1_000 });
    const { tracks, widenedTo } = selectTracks([far, near, nearPopular, nearLessPopular, staff], query(140));
    expect(tracks.map((t) => t.youtube_id)).toEqual([
      staff.youtube_id,
      near.youtube_id,
      nearPopular.youtube_id, // 差1のうち再生回数が多い方
      nearLessPopular.youtube_id,
      far.youtube_id,
    ]);
    expect(widenedTo).toBe(4);
  });

  it("±4 で足りなければ幅を広げ、狭い幅の曲を先に並べる（遠い Staff pick より近い曲が先）", () => {
    const close = track(142);
    const staffFar = track(152, { is_staff_pick: true });
    const mid = track(147);
    const { tracks, widenedTo } = selectTracks([staffFar, mid, close], query(140));
    expect(tracks.map((t) => t.bpm)).toEqual([142, 147, 152]);
    expect(widenedTo).toBe(12);
  });

  it("範囲の BPM は、指定 BPM が範囲の中なら距離0として扱う", () => {
    // 147〜155 のセットは、150 でも 147 でも 155 でも、ぴったりの曲として先頭に来る
    const range = track(151, { bpm_min: 147, bpm_max: 155 });
    const exact = track(149, { view_count: 900_000 });
    for (const target of [147, 150, 155]) {
      const { tracks } = selectTracks([exact, range], query(target));
      // 149 の曲（再生回数が多い）は距離1〜6、範囲の曲は距離0なので、範囲の曲が先
      expect(tracks[0].youtube_id, `target=${target}`).toBe(range.youtube_id);
    }
    // 範囲の外は、近いほうの端までの差（158 → 上端 155 まで3）で ±4 に入る
    expect(selectTracks([range], query(158)).widenedTo).toBe(4);
    expect(selectTracks([range], query(160)).widenedTo).toBe(8);
  });

  it("±20 を超える曲は使わない", () => {
    expect(selectTracks([track(161), track(119)], query(140))).toEqual({ tracks: [], widenedTo: null });
  });

  it("最大20件。±4 だけで20件あれば、広げない", () => {
    const candidates = [...Array.from({ length: 25 }, () => track(140)), track(146)];
    const { tracks, widenedTo } = selectTracks(candidates, query(140));
    expect(tracks).toHaveLength(MAX_TRACKS);
    expect(tracks.every((t) => t.bpm === 140)).toBe(true);
    expect(widenedTo).toBe(4);
  });

  it("exclude の曲と、BPM が null の曲は除く", () => {
    const skip = track(140);
    const keep = track(140);
    const noBpm = track(140, { bpm: null, bpm_min: null, bpm_max: null });
    const { tracks } = selectTracks([skip, keep, noBpm], query(140, [skip.youtube_id]));
    expect(tracks.map((t) => t.youtube_id)).toEqual([keep.youtube_id]);
  });

  it("画面で使う項目だけを返す（再生回数は返さない）", () => {
    const { tracks } = selectTracks([track(140)], query(140));
    expect(Object.keys(tracks[0]).sort()).toEqual(
      ["bpm", "bpm_max", "bpm_min", "channel_title", "duration_sec", "genre", "is_staff_pick", "title", "youtube_id"].sort(),
    );
  });
});

describe("collectCandidates（幅ごとに順に読む）", () => {
  /** 本物（route）と同じく、Staff picks → 再生回数の多い順で200件までしか返さない */
  function fakeDb(tracks: CandidateTrack[]) {
    const calls: [number, number][] = [];
    const fetchWindow = async (min: number, max: number) => {
      calls.push([min, max]);
      return tracks
        .filter((t) => t.bpm_min !== null && t.bpm_max !== null && t.bpm_min <= max && t.bpm_max >= min)
        .sort((a, b) => Number(b.is_staff_pick) - Number(a.is_staff_pick) || (b.view_count ?? 0) - (a.view_count ?? 0))
        .slice(0, 200);
    };
    return { fetchWindow, calls };
  }

  it("±4 で20件そろえば、それ以上広い範囲は読まない", async () => {
    const db = fakeDb(Array.from({ length: 20 }, () => track(141)));
    await collectCandidates(db.fetchWindow, query(140));
    expect(db.calls).toEqual([[136, 144]]);
  });

  it("足りなければ ±8 → ±12 → ±20 と広げて読む", async () => {
    const db = fakeDb([track(140), track(147), track(158)]);
    const candidates = await collectCandidates(db.fetchWindow, query(140));
    expect(db.calls).toEqual([
      [136, 144],
      [132, 148],
      [128, 152],
      [120, 160],
    ]);
    expect(candidates).toHaveLength(3); // 重複して読んだ曲は1件にまとめる
  });

  it("exclude で除く曲は、そろった件数に数えない", async () => {
    const tracks = Array.from({ length: 20 }, () => track(140));
    const db = fakeDb([...tracks, track(146)]);
    await collectCandidates(db.fetchWindow, query(140, [tracks[0].youtube_id]));
    expect(db.calls).toHaveLength(2); // 19件しかないので ±8 まで読む
  });

  it("一番広い範囲だけを読む方法では取りこぼす、再生回数の少ない近い曲も拾える", async () => {
    // ±4 の外に再生回数の多い曲が大量にあっても、±4 の曲は最初の段階で読まれる
    const popularFar = Array.from({ length: 300 }, () => track(158, { view_count: 1_000_000 }));
    const quietNear = track(140, { view_count: 1_200 });
    const db = fakeDb([...popularFar, quietNear]);
    const result = selectTracks(await collectCandidates(db.fetchWindow, query(140)), query(140));
    expect(result.tracks[0].youtube_id).toBe(quietNear.youtube_id);
  });
});
