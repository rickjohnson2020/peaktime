// YouTube のタイトル・説明文から、ミックスの代表 BPM を読み取る（純粋関数）。
// CLAUDE.md「BPMの抽出」: タイトル → 説明文の順に探す。範囲は中央値。80〜200 の範囲外は捨てる。
// ジャンルから推測しない（読み取れなければ null）。
//
// タイトルや説明文は信頼できないテキスト（CLAUDE.md）。ここでは数字を読むだけで、HTML として扱わない。

export const BPM_MIN = 80;
export const BPM_MAX = 200;

/**
 * 範囲として認める幅の上限。「90-180 BPM」のように広すぎる範囲は、
 * 「いろいろなテンポの曲が入っている」という意味なので、代表値にならない。
 */
export const MAX_RANGE_SPAN = 30;

/** 説明文は長いことがあるので、先頭のこの文字数だけを調べる（トラックリストは通常この範囲に収まる） */
const MAX_DESCRIPTION_LENGTH = 5000;

export type ParsedBpm = { bpm: number; source: "title" | "description" };

// 数字: 2〜3桁（小数可）。直前に数字や小数点があるもの（「2024」の「024」など）は除く。
const NUM = String.raw`(?<![\d.])(\d{2,3}(?:\.\d+)?)`;
// 「bpm」の直後が英字なら除く（「bpms」などの別の単語の一部を拾わない）
const BPM_WORD = String.raw`bpm(?![a-z])`;
// 範囲: 130-140 / 130–140 / 130 to 140 / 130~140 のあとに bpm
const RANGE_RE = new RegExp(String.raw`${NUM}\s*(?:-|–|—|~|to)\s*(\d{2,3}(?:\.\d+)?)\s*${BPM_WORD}`, "gi");
// 単独: 140bpm / 140 bpm / 140-bpm（CLAUDE.md の /(\d{2,3})\s?-?\s?bpm/i）
const SINGLE_RE = new RegExp(String.raw`${NUM}\s?-?\s?${BPM_WORD}`, "gi");

function inRange(bpm: number): boolean {
  return bpm >= BPM_MIN && bpm <= BPM_MAX;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * テキスト中の BPM の記述をすべて集める。範囲は中央値を1件として数える。
 * 範囲外の値・広すぎる範囲は捨てる。
 */
export function findBpmMentions(text: string): number[] {
  const values: number[] = [];
  let rest = text;

  // 範囲を先に読み、読んだ部分は消してから単独の値を探す（「130-140 BPM」の「140」を二重に数えない）
  rest = rest.replace(RANGE_RE, (_m, a: string, b: string) => {
    const lo = Number(a);
    const hi = Number(b);
    if (inRange(lo) && inRange(hi) && Math.abs(hi - lo) <= MAX_RANGE_SPAN) values.push((lo + hi) / 2);
    return " ";
  });

  for (const m of rest.matchAll(SINGLE_RE)) {
    const v = Number(m[1]);
    if (inRange(v)) values.push(v);
  }
  return values;
}

/** ひとつのテキストから代表 BPM を決める。複数あれば中央値。なければ null */
function representativeBpm(text: string): number | null {
  const values = findBpmMentions(text);
  return values.length === 0 ? null : Math.round(median(values));
}

export function parseBpm(title: string, description: string | null | undefined): ParsedBpm | null {
  const fromTitle = representativeBpm(title);
  if (fromTitle !== null) return { bpm: fromTitle, source: "title" };

  const fromDescription = representativeBpm((description ?? "").slice(0, MAX_DESCRIPTION_LENGTH));
  if (fromDescription !== null) return { bpm: fromDescription, source: "description" };

  return null;
}
