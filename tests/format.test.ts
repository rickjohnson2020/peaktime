import { describe, expect, it } from "vitest";

import { copy } from "@/lib/copy";
import { formatClock, formatRemaining, remainingFraction, remainingMinutes } from "@/lib/format";

describe("formatRemaining", () => {
  it.each([
    [25 * 60_000, "25:00"],
    [25 * 60_000 - 1, "25:00"], // 秒は切り上げ（押した直後に 24:59 にならない）
    [24 * 60_000 + 59_001, "25:00"],
    [24 * 60_000 + 59_000, "24:59"],
    [61_000, "01:01"],
    [200, "00:01"], // 残りがある間は 00:00 にしない
    [0, "00:00"],
    [-500, "00:00"],
    [90 * 60_000, "90:00"], // 60分以上もそのまま
  ])("%i ms → %s", (ms, expected) => {
    expect(formatRemaining(ms)).toBe(expected);
  });
});

describe("remainingMinutes", () => {
  it("分は切り上げる（24分1秒なら 25 分）", () => {
    expect(remainingMinutes(24 * 60_000 + 1000)).toBe(25);
    expect(remainingMinutes(24 * 60_000)).toBe(24);
    expect(remainingMinutes(1)).toBe(1);
    expect(remainingMinutes(0)).toBe(0);
  });

  it("1分の間は同じ値になる（読み上げが1分に1回になる）", () => {
    const values = new Set<number>();
    for (let ms = 24 * 60_000 + 1; ms <= 25 * 60_000; ms += 250) values.add(remainingMinutes(ms));
    expect([...values]).toEqual([25]);
  });
});

describe("remainingFraction", () => {
  it("残りの割合を 0〜1 に収める", () => {
    expect(remainingFraction(25, 100)).toBe(0.25);
    expect(remainingFraction(150, 100)).toBe(1);
    expect(remainingFraction(-5, 100)).toBe(0);
    expect(remainingFraction(10, 0)).toBe(0);
  });
});

describe("formatClock", () => {
  it("24時間表記の時刻と、英語の曜日・月を返す", () => {
    const d = new Date(2026, 10, 30, 21, 5); // ローカル時刻 2026-11-30 21:05（月曜）
    expect(formatClock(d)).toEqual({ time: "21:05", date: "Mon, Nov 30" });
  });
});

describe("copy", () => {
  it("画面上の用語に沿っている", () => {
    expect(copy.phase).toEqual({ work: "Focus", short: "Short cooldown", long: "Long cooldown" });
    expect(copy.setProgress(2, 4)).toBe("Set 2 of 4");
    expect(copy.documentTitle("24:13", "Focus")).toBe("24:13 · Focus · Peaktime");
  });

  it("残り1分のときだけ単数形にする", () => {
    expect(copy.remainingAnnouncement(1)).toBe("1 minute remaining");
    expect(copy.remainingAnnouncement(5)).toBe("5 minutes remaining");
  });
});
