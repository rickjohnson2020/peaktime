import { describe, expect, it } from "vitest";

import { GENRES } from "@/lib/database.types";
import {
  allCombos,
  BPM_BANDS,
  combosForDay,
  dayIndex,
  daysToCoverAll,
  estimateIngestUnits,
  GENRE_BANDS,
  QUOTA,
  SEARCHES_PER_DAY,
  searchQuery,
  type Combo,
} from "@/lib/rotation";

const key = (c: Combo) => `${c.genre}@${c.band}`;

describe("組み合わせの定義", () => {
  it("すべてのジャンルに BPM 帯があり、帯は CLAUDE.md の BPM 帯から選ばれている", () => {
    expect(Object.keys(GENRE_BANDS).sort()).toEqual([...GENRES].sort());
    for (const bands of Object.values(GENRE_BANDS)) {
      expect(bands.length).toBeGreaterThan(0);
      for (const b of bands) expect(BPM_BANDS).toContain(b);
    }
  });

  it("CLAUDE.md の BPM 帯は、どれも少なくとも1つのジャンルで検索される", () => {
    const used = new Set(allCombos().map((c) => c.band));
    expect([...used].sort((a, b) => a - b)).toEqual([...BPM_BANDS]);
  });

  it("組み合わせに重複がない", () => {
    const keys = allCombos().map(key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("140 BPM の techno を含む（取り込みジョブの完了条件で使う）", () => {
    expect(allCombos().map(key)).toContain("techno@140");
  });
});

describe("combosForDay", () => {
  const combos = allCombos();
  const total = combos.length;

  it("同じ日なら、何度呼んでも同じ結果（cron の再実行で変わらない）", () => {
    expect(combosForDay(20_000, 10)).toEqual(combosForDay(20_000, 10));
  });

  it("1日の件数は perDay 件（組み合わせの数を超えない）で、日の中で重複しない", () => {
    for (const perDay of [1, 5, 10, total, total + 7]) {
      const day = combosForDay(20_000, perDay);
      expect(day).toHaveLength(Math.min(perDay, total));
      expect(new Set(day.map(key)).size).toBe(day.length);
    }
  });

  it("どの perDay でも、daysToCoverAll 日続ければすべての組み合わせを回る", () => {
    for (let perDay = 1; perDay <= total + 3; perDay++) {
      for (const startDay of [0, 1, 20_000, 20_421]) {
        const seen = new Set<string>();
        for (let d = 0; d < daysToCoverAll(perDay, total); d++) {
          combosForDay(startDay + d, perDay).forEach((c) => seen.add(key(c)));
        }
        expect(seen.size, `perDay=${perDay} startDay=${startDay}`).toBe(total);
      }
    }
  });

  it("perDay が組み合わせの数を割り切れるなら、1周の間に各組み合わせはちょうど1回", () => {
    const counts = new Map<string, number>();
    const perDay = 1;
    for (let d = 0; d < total; d++) {
      combosForDay(d, perDay).forEach((c) => counts.set(key(c), (counts.get(key(c)) ?? 0) + 1));
    }
    expect([...counts.values()].every((n) => n === 1)).toBe(true);
  });

  it("全部を毎日検索する場合も、先頭に来る組み合わせは日ごとに変わる（途中で打ち切られても偏らない）", () => {
    const firsts = new Set(
      Array.from({ length: total }, (_, d) => key(combosForDay(d, total + 5)[0])),
    );
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("負の日付や空の一覧でも壊れない", () => {
    expect(combosForDay(-3, 4)).toHaveLength(4);
    expect(combosForDay(5, 3, [])).toEqual([]);
  });

  it.each([0, -1, 2.5, Number.NaN])("不正な perDay（%s）を拒否する", (perDay) => {
    expect(() => combosForDay(1, perDay)).toThrow(RangeError);
  });
});

describe("dayIndex", () => {
  it("UTC の日付で切り替わる", () => {
    expect(dayIndex(new Date("2026-11-30T23:59:59Z"))).toBe(dayIndex(new Date("2026-11-30T00:00:00Z")));
    expect(dayIndex(new Date("2026-12-01T00:00:00Z"))).toBe(dayIndex(new Date("2026-11-30T00:00:00Z")) + 1);
    expect(dayIndex(new Date("1970-01-01T12:00:00Z"))).toBe(0);
  });
});

describe("クォータ", () => {
  it("1日の検索は CLAUDE.md の上限（60回・6,000ユニット程度）に収まる", () => {
    expect(SEARCHES_PER_DAY).toBeLessThanOrEqual(60);
    expect(SEARCHES_PER_DAY * QUOTA.searchCost).toBeLessThanOrEqual(QUOTA.searchBudget);
  });

  it("取り込みジョブの見込みを引いても、死活チェック用に 4,000 ユニット以上残る", () => {
    const used = estimateIngestUnits(SEARCHES_PER_DAY);
    expect(QUOTA.dailyLimit - used).toBeGreaterThanOrEqual(4_000);
  });

  it("見込みは検索と videos.list（50件ずつ）の合計", () => {
    // 30回 × 25件 = 750件 → videos.list 15回
    expect(estimateIngestUnits(30)).toBe(30 * 100 + 15);
    // 1回 × 25件 → videos.list 1回
    expect(estimateIngestUnits(1)).toBe(101);
  });
});

describe("searchQuery", () => {
  it('"{band} bpm {genre} mix" の形にし、ジャンルのハイフンは空白にする', () => {
    expect(searchQuery({ band: 140, genre: "techno" })).toBe("140 bpm techno mix");
    expect(searchQuery({ band: 174, genre: "drum-and-bass" })).toBe("174 bpm drum and bass mix");
    expect(searchQuery({ band: 150, genre: "hard-techno" })).toBe("150 bpm hard techno mix");
  });
});
