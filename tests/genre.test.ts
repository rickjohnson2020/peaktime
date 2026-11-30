import { describe, expect, it } from "vitest";

import { detectGenres, resolveGenre } from "@/lib/genre";

describe("detectGenres", () => {
  it.each([
    ["Dark Techno Mix 140 BPM", ["techno"]],
    ["Hard Techno 150bpm", ["hard-techno"]], // techno としては数えない
    ["HARD-TECHNO rave", ["hard-techno"]],
    ["Tech House Club Vibes MIX 2026", ["tech-house"]], // house としては数えない
    ["Deep House Sunset Session", ["house"]],
    ["Progressive House & Techno", ["techno", "house"]],
    ["UPLIFTING | MELODIC | 140 BPM | TRANCE MIX", ["trance"]],
    ["Psytrance journey 145", ["trance"]],
    ["Liquid Drum and Bass 174", ["drum-and-bass"]],
    ["DnB rollers", ["drum-and-bass"]],
    ["drum & bass 2 hours", ["drum-and-bass"]],
    ["Drum n Bass mix", ["drum-and-bass"]],
  ])("%s → %j", (text, genres) => {
    expect(detectGenres(text)).toEqual(genres);
  });

  it.each([
    ["Warehouse Session 140 BPM"], // warehouse の house は数えない
    ["Technology podcast"], // technology の techno は数えない
    ["Housewarming party"],
    ["1 Hour Elliptical Cardio | 140 BPM EDM Workout"],
  ])("ジャンルとして数えない: %s", (text) => {
    expect(detectGenres(text)).toEqual([]);
  });
});

describe("resolveGenre", () => {
  it("タイトルに検索したジャンルがあれば、そのジャンル（ほかのジャンルがあっても）", () => {
    expect(resolveGenre("Progressive House & Techno 140 BPM", "", "techno")).toEqual({ ok: true, genre: "techno" });
  });

  it("タイトルに別のジャンルが1つだけなら、付け替える", () => {
    expect(resolveGenre("Tech House Festival Mix 140 BPM", "", "techno")).toEqual({ ok: true, genre: "tech-house" });
    expect(resolveGenre("140 BPM TRANCE MIX", "", "techno")).toEqual({ ok: true, genre: "trance" });
  });

  it("タイトルに別のジャンルが複数なら、決められないので使わない", () => {
    expect(resolveGenre("Trance & Tech House 140", "", "techno")).toEqual({ ok: false });
  });

  it("タイトルになければ、説明文に検索したジャンルがあるときだけ使う", () => {
    expect(resolveGenre("Hypnotic Dark Velocity 140 BPM", "Underground techno set", "techno")).toEqual({
      ok: true,
      genre: "techno",
    });
    expect(resolveGenre("Hypnotic Dark Velocity 140 BPM", "Best trance vibes", "techno")).toEqual({ ok: false });
    expect(resolveGenre("Elliptical Cardio 140 BPM", "EDM workout", "techno")).toEqual({ ok: false });
  });
});
