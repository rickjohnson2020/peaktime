// タイトル・説明文に書かれたジャンルを確かめる（純粋関数）。
// 検索したジャンルをそのまま付けると、「140 bpm techno mix」で見つかった tech house や trance の
// ミックスが techno として入ってしまう。書かれているジャンル名で確かめ、必要なら付け替える。

import type { Genre } from "./database.types";

/**
 * ジャンルの書き方。より具体的なもの（tech house、hard techno）を先に調べ、
 * 見つかった部分は消してから一般的なもの（house、techno）を調べる。
 * 「warehouse」の house や「technology」の techno を拾わないよう、語の境界で区切る。
 */
const PATTERNS: [Genre, RegExp][] = [
  ["drum-and-bass", /\b(?:drum\s*(?:&|and|n|'n'|’n’)\s*bass|dnb|d&b|d'n'b)(?![a-z])/gi],
  ["hard-techno", /\bhard\s*-?\s*techno\b/gi],
  ["tech-house", /\btech\s*-?\s*house\b/gi],
  ["techno", /\btechno\b/gi],
  ["trance", /\b(?:psy\s*-?\s*)?trance\b/gi],
  ["house", /\bhouse\b/gi],
];

/** テキストに書かれているジャンル（重複なし、見つかった順ではなく PATTERNS の順） */
export function detectGenres(text: string): Genre[] {
  const found: Genre[] = [];
  let rest = text;
  for (const [genre, re] of PATTERNS) {
    let hit = false;
    rest = rest.replace(re, () => {
      hit = true;
      return " ";
    });
    if (hit) found.push(genre);
  }
  return found;
}

export type GenreResolution = { ok: true; genre: Genre } | { ok: false };

/**
 * 保存するジャンルを決める。
 * 1. タイトルに検索したジャンルがあれば、そのジャンル
 * 2. タイトルに別のジャンルが1つだけ書かれていれば、そのジャンルに付け替える
 *    （例: techno で検索して「Tech House Mix」→ tech-house）
 * 3. タイトルに複数の別ジャンルがあれば、どれか決められないので使わない
 * 4. タイトルにジャンルがなければ、説明文に検索したジャンルがあるときだけ使う
 */
export function resolveGenre(title: string, description: string, searched: Genre): GenreResolution {
  const inTitle = detectGenres(title);
  if (inTitle.includes(searched)) return { ok: true, genre: searched };
  if (inTitle.length === 1) return { ok: true, genre: inTitle[0] };
  if (inTitle.length > 1) return { ok: false };
  return detectGenres(description).includes(searched) ? { ok: true, genre: searched } : { ok: false };
}
