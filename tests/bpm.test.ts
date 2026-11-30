import { describe, expect, it } from "vitest";

import { bpmDistance, findBpmMentions, parseBpm } from "@/lib/bpm";

// タイトルと説明文は、実際にありそうな形を手で書いたダミー（API のレスポンスは保存しない: CLAUDE.md）

describe("parseBpm: タイトルから読む", () => {
  it.each([
    ["140 BPM Techno Mix", 140],
    ["Hard Techno 150bpm", 150],
    ["Techno 138bpm | Set #12", 138], // 紛らわしい例: "#12" は BPM ではない
    ["DARK TECHNO MIX | 135 BPM | Warehouse Session", 135],
    ["Drum and Bass Mix 2024 — 174 BPM rollers", 174], // 年号と BPM が両方ある
    ["1 Hour Deep House Mix (122 BPM) for Focus", 122],
    ["Psytrance 145-bpm journey", 145],
    ["Minimal Techno 128 Bpm", 128],
    ["melodic techno 124BPM sunset mix", 124],
    ["Tech House Mix 126.5 BPM", 127], // 小数は四捨五入
  ])("%s → %i", (title, bpm) => {
    expect(parseBpm(title, "")).toMatchObject({ bpm, source: "title" });
  });
});

describe("parseBpm: 範囲は中央値を四捨五入", () => {
  it.each([
    ["Techno Mix 130-140 BPM", 135],
    ["Hard Techno 150-155bpm", 153], // 152.5 → 153
    ["Trance Classics 136–140 BPM", 138], // en ダッシュ
    ["House 120 to 124 BPM | Sunday Session", 122],
    ["Hardgroove 140~145bpm", 143], // 142.5 → 143
    ["Peak Time Techno 140 - 132 BPM", 136], // 逆順でもよい
  ])("%s → %i", (title, bpm) => {
    expect(parseBpm(title, "")).toMatchObject({ bpm, source: "title" });
  });

  it("広すぎる範囲（いろいろなテンポの寄せ集め）は使わない", () => {
    expect(parseBpm("Mixed Genres 90-180 BPM Workout", "")).toBeNull();
  });
});

describe("parseBpm: 紛らわしいタイトル（CLAUDE.md の例を含む）", () => {
  it.each([
    ["Top 140 Tracks of the Year"], // "bpm" がない
    ["2024 BPM Mix"], // 4桁の一部（024）を読まない
    // 上の例は「024」が 24 として範囲外で捨てられるだけでも null になるので、
    // 末尾の3桁が範囲内に入る4桁でも、一部を読まないことを確かめる
    ["Podcast 1140 BPM Edition"],
    ["BPM Festival 2023 Recap"], // 数字が bpm の前にない
    ["Techno Mix Vol. 140"],
    ["Lofi Beats 70 BPM to Study"], // 80 未満
    ["Speedcore 300 BPM"], // 200 超
    ["Frenchcore 210bpm Madness"], // 200 超
    ["Deep House Mix | 2 Hours"],
    ["128bpms of pure groove"], // "bpms" は別の単語として扱う
  ])("%s → null", (title) => {
    expect(parseBpm(title, "")).toBeNull();
  });
});

describe("parseBpm: 説明文から読む", () => {
  it("タイトルにないときだけ、説明文から読む", () => {
    const description = [
      "Recorded live at the warehouse.",
      "Tempo: 132 BPM all night.",
      "Follow me on SoundCloud.",
    ].join("\n");
    expect(parseBpm("Warehouse Techno Session #7", description)).toMatchObject({
      bpm: 132,
      source: "description",
    });
  });

  it("タイトルにあれば、説明文の BPM は使わない", () => {
    expect(parseBpm("Techno 140 BPM", "Previous mix was 128 BPM")).toMatchObject({
      bpm: 140,
      source: "title",
    });
  });

  it("トラックリストに曲ごとの BPM が並んでいたら、中央値を代表値にする", () => {
    const description = [
      "Tracklist:",
      "00:00 Artist A - Opening (130 BPM)",
      "05:12 Artist B - Rise (132 BPM)",
      "11:40 Artist C - Drive (134 BPM)",
      "18:03 Artist D - Peak (140 BPM)",
      "25:30 Artist E - Outro (128 BPM)",
    ].join("\n");
    // 複数の記述は、中央値を1つの値（範囲の上下が同じ）として使う
    expect(parseBpm("Techno Journey", description)).toEqual({ bpm: 132, min: 132, max: 132, source: "description" });
  });

  it("説明文が null / undefined / 空でも動く", () => {
    expect(parseBpm("No tempo here", null)).toBeNull();
    expect(parseBpm("No tempo here", undefined)).toBeNull();
    expect(parseBpm("No tempo here", "")).toBeNull();
  });

  it("とても長い説明文でも、先頭の部分だけを調べる", () => {
    const description = "x".repeat(10_000) + " 140 BPM";
    expect(parseBpm("Long description", description)).toBeNull();
  });

  it("ジャンル名から推測しない", () => {
    expect(parseBpm("Drum and Bass Mix", "The best drum and bass rollers")).toBeNull();
  });
});

describe("parseBpm: 範囲を範囲のまま返す", () => {
  it("範囲の記述が1件なら、その範囲と中央の代表値", () => {
    expect(parseBpm("Hard Techno 150-155bpm", "")).toEqual({ bpm: 153, min: 150, max: 155, source: "title" });
    expect(parseBpm("Peak Time Techno 140 - 132 BPM", "")).toEqual({ bpm: 136, min: 132, max: 140, source: "title" });
  });

  it("単独の値なら、範囲の上下が同じ", () => {
    expect(parseBpm("Techno 140 BPM", "")).toEqual({ bpm: 140, min: 140, max: 140, source: "title" });
  });

  it("小数の範囲は、端も四捨五入する", () => {
    expect(parseBpm("Techno 136.5-140.4 BPM", "")).toEqual({ bpm: 138, min: 137, max: 140, source: "title" });
  });
});

describe("findBpmMentions", () => {
  it("範囲は1件として数え、範囲の端を二重に数えない", () => {
    expect(findBpmMentions("130-140 BPM")).toEqual([{ lo: 130, hi: 140 }]);
  });

  it("範囲外の値だけを捨て、ほかは残す", () => {
    expect(findBpmMentions("Warmup 70 BPM then 128 BPM")).toEqual([{ lo: 128, hi: 128 }]);
  });

  it("複数の記述をすべて集める", () => {
    expect(findBpmMentions("House 124 BPM → Techno 132 BPM")).toEqual([
      { lo: 124, hi: 124 },
      { lo: 132, hi: 132 },
    ]);
  });
});

describe("bpmDistance（指定 BPM と範囲の距離）", () => {
  it.each([
    [150, 147, 155, 0], // 範囲の中
    [147, 147, 155, 0], // 端もちょうど
    [144, 147, 155, 3], // 下端までの差
    [158, 147, 155, 3], // 上端までの差
    [140, 140, 140, 0], // 1つの値
    [136, 140, 140, 4],
  ])("target=%i, range=%i〜%i → %i", (target, min, max, distance) => {
    expect(bpmDistance(target, min, max)).toBe(distance);
  });
});
