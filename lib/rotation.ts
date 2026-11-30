// 取り込みジョブ（/api/cron/ingest）が、その日に検索する（BPM帯, ジャンル）の組み合わせを選ぶ（純粋関数）。
//
// - YouTube Data API の search.list は1回100ユニット。1日の上限は10,000ユニット（CLAUDE.md「クォータ」）。
//   検索は1日 SEARCHES_PER_DAY 回までにし、死活チェック用の余裕を残す。
// - 同じ日なら何度呼んでも同じ組み合わせを返す（cron の再実行で結果が変わらない＝冪等）。
// - 日ごとに開始位置をずらすので、連続した数日ですべての組み合わせを回る。
//   途中でクォータが尽きて打ち切られても、毎日同じ組み合わせだけが後回しになることはない。

import type { Genre } from "./database.types";

/** 検索に使う BPM 帯（CLAUDE.md「ジャンルとBPM帯」） */
export const BPM_BANDS = [120, 124, 128, 132, 136, 140, 145, 150, 160, 174] as const;
export type BpmBand = (typeof BPM_BANDS)[number];

/**
 * ジャンルごとに検索する BPM 帯。ほぼ存在しない組み合わせ（120 BPM の drum and bass など）を検索すると、
 * 1回100ユニットを無駄にするので、そのジャンルで実際によく使われるテンポに絞る。
 * Tempo ramp（同じジャンルで BPM 帯を上げていく）で使う帯は、そのジャンルに含めておく。
 */
export const GENRE_BANDS: Record<Genre, readonly BpmBand[]> = {
  house: [120, 124, 128],
  "tech-house": [124, 128, 132],
  techno: [124, 128, 132, 136, 140, 145],
  "hard-techno": [140, 145, 150, 160],
  trance: [128, 132, 136, 140, 145],
  "drum-and-bass": [160, 174],
};

/** 1日に検索する回数の上限 */
export const SEARCHES_PER_DAY = 30;

/** YouTube Data API のユニット（CLAUDE.md「クォータ」） */
export const QUOTA = {
  dailyLimit: 10_000,
  searchCost: 100,
  videosListCost: 1,
  /** search.list の maxResults */
  resultsPerSearch: 25,
  /** videos.list は1回50件まで */
  idsPerVideosList: 50,
  /** 検索に使ってよい上限（CLAUDE.md: 最大60回 = 6,000ユニット程度。残りは死活チェック用） */
  searchBudget: 6_000,
} as const;

export type Combo = { band: BpmBand; genre: Genre };

/** すべての組み合わせ（ジャンル順 → BPM 帯の昇順。順番は固定） */
export function allCombos(): Combo[] {
  return (Object.keys(GENRE_BANDS) as Genre[]).flatMap((genre) =>
    GENRE_BANDS[genre].map((band) => ({ band, genre })),
  );
}

const MS_PER_DAY = 86_400_000;

/** UTC の日付で数えた通し番号（1970-01-01 が 0）。cron は UTC で動くので UTC で数える */
export function dayIndex(date: Date): number {
  return Math.floor(date.getTime() / MS_PER_DAY);
}

/**
 * その日に検索する組み合わせ。
 * 開始位置を (day × perDay) だけずらし、そこから perDay 件を順に取る（最後まで行ったら先頭に戻る）。
 * perDay が組み合わせの数以上なら、すべてを返す（並び順だけが日ごとに変わる）。
 */
export function combosForDay(day: number, perDay: number, combos: readonly Combo[] = allCombos()): Combo[] {
  if (!Number.isInteger(perDay) || perDay < 1) throw new RangeError(`Invalid perDay: ${perDay}`);
  if (!Number.isInteger(day)) throw new RangeError(`Invalid day: ${day}`);
  const total = combos.length;
  if (total === 0) return [];

  const count = Math.min(perDay, total);
  // 負の日付でも 0〜total-1 に収める
  const start = (((day * perDay) % total) + total) % total;
  return Array.from({ length: count }, (_, i) => combos[(start + i) % total]);
}

/** すべての組み合わせを1回ずつ回るのにかかる日数 */
export function daysToCoverAll(perDay: number, total: number = allCombos().length): number {
  return Math.ceil(total / perDay);
}

/** 1日の取り込みジョブで使うユニットの見込み（検索 + 見つかった動画の videos.list） */
export function estimateIngestUnits(searches: number): number {
  const ids = searches * QUOTA.resultsPerSearch;
  return searches * QUOTA.searchCost + Math.ceil(ids / QUOTA.idsPerVideosList) * QUOTA.videosListCost;
}

/** 検索クエリ（CLAUDE.md: "{band} bpm {genre} mix"）。ジャンルのハイフンは空白にする */
export function searchQuery(combo: Combo): string {
  return `${combo.band} bpm ${combo.genre.replaceAll("-", " ")} mix`;
}

/**
 * 手動実行用: クエリ文字列の band と genre から組み合わせを作る。
 * どちらもなければ null（その日のローテーションを使う）。不正なら RangeError。
 * 手動実行では、GENRE_BANDS にない組み合わせも試せるようにする。
 */
export function parseComboParams(band: string | null, genre: string | null): Combo | null {
  if (band === null && genre === null) return null;
  const b = Number(band);
  if (!BPM_BANDS.includes(b as BpmBand)) throw new RangeError(`Invalid band: ${band}`);
  if (!genre || !(genre in GENRE_BANDS)) throw new RangeError(`Invalid genre: ${genre}`);
  return { band: b as BpmBand, genre: genre as Genre };
}
