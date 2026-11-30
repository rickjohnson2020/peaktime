import { describe, expect, it } from "vitest";

import { normalizeVideoId, parseStaffPicks, staffPickRow } from "@/lib/staffPicks";
import type { VideoInfo } from "@/lib/youtube";

const ID = "abcDEF12_-x"; // 11文字のダミー ID

describe("normalizeVideoId", () => {
  it.each([
    [ID, ID],
    [`  ${ID}  `, ID],
    [`https://www.youtube.com/watch?v=${ID}`, ID],
    [`https://youtube.com/watch?v=${ID}&t=120s`, ID],
    [`https://m.youtube.com/watch?v=${ID}`, ID],
    [`https://music.youtube.com/watch?v=${ID}`, ID],
    [`https://youtu.be/${ID}?si=share`, ID],
    [`https://www.youtube.com/live/${ID}`, ID],
    [`https://www.youtube.com/embed/${ID}`, ID],
  ])("%s → ID", (input, id) => {
    expect(normalizeVideoId(input)).toBe(id);
  });

  it.each(["", "short", "https://example.com/watch?v=abcDEF12_-x", "https://www.youtube.com/watch?v=bad", "not a url"])(
    "読めないもの（%s）は null",
    (input) => {
      expect(normalizeVideoId(input)).toBeNull();
    },
  );
});

describe("parseStaffPicks", () => {
  it("正しい一覧を返す（URL は ID にする）", () => {
    expect(
      parseStaffPicks([
        { youtube_id: ID, bpm: 140, genre: "techno" },
        { youtube_id: "https://youtu.be/ZYXwvu98_-a", bpm: 124, genre: "house" },
      ]),
    ).toEqual({
      picks: [
        { youtube_id: ID, bpm: 140, genre: "techno" },
        { youtube_id: "ZYXwvu98_-a", bpm: 124, genre: "house" },
      ],
    });
  });

  it("空の一覧も受け付ける", () => {
    expect(parseStaffPicks([])).toEqual({ picks: [] });
  });

  it("不正な行があれば、どの行が何で不正かをすべて返す（一部だけ保存しない）", () => {
    const result = parseStaffPicks([
      { youtube_id: ID, bpm: 140, genre: "techno" },
      { youtube_id: "bad", bpm: 140, genre: "techno" },
      { youtube_id: "ZYXwvu98_-a", bpm: 139.5, genre: "techno" },
      { youtube_id: "QWErty12_-z", bpm: 140, genre: "dubstep" },
      { youtube_id: ID, bpm: 141, genre: "techno" },
      "not an object",
    ]);
    expect(result).toEqual({
      errors: [
        "#2: youtube_id must be a video id or YouTube URL",
        "#3: bpm must be an integer from 80 to 200",
        "#4: genre must be one of techno, hard-techno, house, tech-house, trance, drum-and-bass",
        `#5: duplicate youtube_id ${ID}`,
        "#6: must be an object",
      ],
    });
  });

  it("配列でなければエラー", () => {
    expect(parseStaffPicks({ youtube_id: ID })).toEqual({ errors: ["staff-picks.json must be an array"] });
  });
});

describe("staffPickRow", () => {
  const checkedAt = "2026-12-01T00:00:00.000Z";
  const video: VideoInfo = {
    id: ID,
    title: "My favourite techno set",
    description: "",
    channelTitle: "DJ",
    duration: "PT1H",
    viewCount: 800, // 取り込みの条件（1,000回）を満たさなくても、手で選んだものは保存する
    embeddable: true,
    privacyStatus: "public",
    liveBroadcastContent: "none",
  };

  it("BPM とジャンルは手で決めた値、タイトルなどは YouTube の値を使う", () => {
    expect(staffPickRow({ youtube_id: ID, bpm: 138, genre: "techno" }, video, checkedAt)).toEqual({
      youtube_id: ID,
      bpm: 138,
      bpm_source: "manual",
      genre: "techno",
      is_staff_pick: true,
      embeddable: true,
      title: "My favourite techno set",
      channel_title: "DJ",
      duration_sec: 3600,
      view_count: 800,
      last_checked_at: checkedAt,
    });
  });

  it("見つからない動画は embeddable=false で保存する（表示はされない）", () => {
    expect(staffPickRow({ youtube_id: ID, bpm: 138, genre: "techno" }, undefined, checkedAt)).toMatchObject({
      embeddable: false,
      title: null,
      is_staff_pick: true,
    });
  });

  it("非表示の設定（is_hidden）は含めない（既存の行を上書きしない）", () => {
    expect(staffPickRow({ youtube_id: ID, bpm: 138, genre: "techno" }, video, checkedAt)).not.toHaveProperty(
      "is_hidden",
    );
  });
});
