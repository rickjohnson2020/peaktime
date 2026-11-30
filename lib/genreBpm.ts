// ジャンルごとに選べる BPM の範囲（純粋関数）。CLAUDE.md「ジャンルとBPM帯」。
//
// ジャンルごとにテンポはだいたい決まっている（120 BPM の hard techno はほぼない）。
// ない組み合わせを選ぶと、表示と違うテンポの曲が流れるか、何も流れないので、範囲の中だけで選べるようにする。
// 範囲は、取り込みで検索する BPM 帯（lib/rotation.ts の GENRE_BANDS）に少し余裕を持たせたもの。
// 片方だけ変えて食い違わないように、テストで「どの帯も範囲に入る」ことを確かめている。

import type { Genre } from "./database.types";

export type BpmRange = { min: number; max: number };

export const GENRE_BPM_RANGES: Record<Genre, BpmRange> = {
  house: { min: 116, max: 132 },
  "tech-house": { min: 120, max: 136 },
  techno: { min: 120, max: 150 },
  "hard-techno": { min: 136, max: 165 },
  trance: { min: 124, max: 150 },
  "drum-and-bass": { min: 160, max: 180 },
};

/** どのジャンルでも選べる範囲の全体（設定の検証に使う） */
export const ANY_GENRE_BPM_RANGE: BpmRange = {
  min: Math.min(...Object.values(GENRE_BPM_RANGES).map((r) => r.min)),
  max: Math.max(...Object.values(GENRE_BPM_RANGES).map((r) => r.max)),
};

/** BPM をそのジャンルの範囲に収める（範囲の外なら近いほうの端） */
export function clampBpmToGenre(bpm: number, genre: Genre): number {
  const { min, max } = GENRE_BPM_RANGES[genre];
  return Math.min(max, Math.max(min, bpm));
}
