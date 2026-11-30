import { describe, expect, it } from "vitest";

import { MAX_START_FRACTION, pickNextTrack, randomStartSeconds, shouldSwitchTrack, tracksUrl } from "@/lib/musicQueue";
import { MAX_RECENT, parseIdList, pushId } from "@/lib/trackLists";
import type { PublicTrack } from "@/lib/trackQuery";

function track(id: string): PublicTrack {
  return {
    youtube_id: id.padEnd(11, "x"),
    title: id,
    channel_title: "C",
    duration_sec: 3600,
    bpm: 140,
    bpm_min: 140,
    bpm_max: 140,
    genre: "techno",
    is_staff_pick: false,
  };
}
const [a, b, c] = ["aaa", "bbb", "ccc"].map(track);
const none = { hidden: new Set<string>(), recent: [] as string[], currentId: null };

describe("pickNextTrack", () => {
  it("API の並び順の先頭を選ぶ", () => {
    expect(pickNextTrack([a, b, c], none)).toBe(a);
  });

  it("いらない曲と、今流している曲は選ばない", () => {
    expect(pickNextTrack([a, b, c], { ...none, hidden: new Set([a.youtube_id]) })).toBe(b);
    expect(pickNextTrack([a, b, c], { ...none, currentId: a.youtube_id })).toBe(b);
  });

  it("最近聴いた曲は後回しにする", () => {
    expect(pickNextTrack([a, b, c], { ...none, recent: [a.youtube_id, b.youtube_id] })).toBe(c);
  });

  it("全部が最近聴いた曲なら、いちばん前に聴いた曲を選ぶ", () => {
    const recent = [b.youtube_id, c.youtube_id, a.youtube_id]; // b がいちばん前
    expect(pickNextTrack([a, b, c], { ...none, recent })).toBe(b);
    expect(pickNextTrack([a, b, c], { ...none, recent, currentId: b.youtube_id })).toBe(c);
  });

  it("選べる曲がなければ null", () => {
    expect(pickNextTrack([], none)).toBeNull();
    expect(pickNextTrack([a], { ...none, currentId: a.youtube_id })).toBeNull();
    expect(pickNextTrack([a, b], { ...none, hidden: new Set([a.youtube_id, b.youtube_id]) })).toBeNull();
  });
});

describe("randomStartSeconds", () => {
  it("長さの 0〜40% のどこかから始める", () => {
    expect(randomStartSeconds(3600, 0)).toBe(0);
    expect(randomStartSeconds(3600, 0.5)).toBe(720);
    expect(randomStartSeconds(3600, 0.999999)).toBeLessThan(3600 * MAX_START_FRACTION);
  });

  it("長さが分からなければ最初から", () => {
    expect(randomStartSeconds(null, 0.7)).toBe(0);
    expect(randomStartSeconds(0, 0.7)).toBe(0);
  });

  it("random が範囲外でも 0〜40% に収める", () => {
    expect(randomStartSeconds(1000, -1)).toBe(0);
    expect(randomStartSeconds(1000, 5)).toBe(400);
  });
});

describe("tracksUrl", () => {
  it("BPM とジャンルだけを送る（いらない曲は送らない）", () => {
    expect(tracksUrl(150, "hard-techno")).toBe("/api/tracks?bpm=150&genre=hard-techno");
  });
});

describe("parseIdList / pushId", () => {
  const id = (n: number) => `vid${String(n).padStart(8, "0")}`;

  it("不正な値は捨て、重複は新しいほうを残す", () => {
    expect(parseIdList([id(1), "bad", 42, id(2), id(1)], 10)).toEqual([id(2), id(1)]);
    expect(parseIdList("not a list", 10)).toEqual([]);
  });

  it("足すと最後（いちばん新しい位置）に入り、すでにあれば最後に移る", () => {
    expect(pushId([id(1), id(2)], id(3), 10)).toEqual([id(1), id(2), id(3)]);
    expect(pushId([id(1), id(2)], id(1), 10)).toEqual([id(2), id(1)]);
  });

  it("上限を超えたら古いものから消す", () => {
    const full = Array.from({ length: MAX_RECENT }, (_, i) => id(i));
    const next = pushId(full, id(999), MAX_RECENT);
    expect(next).toHaveLength(MAX_RECENT);
    expect(next[0]).toBe(id(1));
    expect(next.at(-1)).toBe(id(999));
  });
});

describe("shouldSwitchTrack（BPM・ジャンルを変えたあとに切り替えるか）", () => {
  const at = (id: string, min: number, max = min, genre: PublicTrack["genre"] = "techno"): PublicTrack => ({
    ...track(id),
    bpm: Math.round((min + max) / 2),
    bpm_min: min,
    bpm_max: max,
    genre,
  });
  const playing128 = at("p128", 128);

  it("新しい BPM により近い曲なら切り替える（128 → 140 で、140 の曲）", () => {
    expect(shouldSwitchTrack(playing128, at("c140", 140), { bpm: 140, genre: "techno" })).toBe(true);
    // 範囲を持つ曲は、範囲の中なら距離0
    expect(shouldSwitchTrack(playing128, at("c136", 136, 144), { bpm: 140, genre: "techno" })).toBe(true);
  });

  it("今の曲が新しい一覧に入っていても、より近い曲があれば切り替える（範囲を ±12 に広げた一覧に 128 が残る場合）", () => {
    expect(shouldSwitchTrack(playing128, at("c138", 138), { bpm: 140, genre: "techno" })).toBe(true);
  });

  it("同じ距離か遠い曲には切り替えない（128 → 129 で、もう1本の 128 の曲）", () => {
    expect(shouldSwitchTrack(playing128, at("c128", 128), { bpm: 129, genre: "techno" })).toBe(false);
    expect(shouldSwitchTrack(playing128, at("c124", 124), { bpm: 129, genre: "techno" })).toBe(false);
  });

  it("休憩中の遅いミックス（128 → 113）で、もっと遅い曲があれば切り替える", () => {
    expect(shouldSwitchTrack(playing128, at("c120", 120), { bpm: 113, genre: "techno" })).toBe(true);
  });

  it("ジャンルが違えば、BPM の距離に関係なく切り替える", () => {
    const hard = at("h128", 128, 128, "hard-techno");
    expect(shouldSwitchTrack(playing128, at("c150", 150, 150, "hard-techno"), { bpm: 128, genre: "hard-techno" })).toBe(true);
    expect(shouldSwitchTrack(hard, at("c128", 128), { bpm: 128, genre: "techno" })).toBe(true);
  });

  it("BPM が分からない曲は、BPM が分かる曲より遠いものとして扱う", () => {
    const unknown = { ...track("unk"), bpm: null, bpm_min: null, bpm_max: null };
    expect(shouldSwitchTrack(unknown, at("c150", 150), { bpm: 128, genre: "techno" })).toBe(true);
    expect(shouldSwitchTrack(playing128, unknown, { bpm: 140, genre: "techno" })).toBe(false);
  });
});
