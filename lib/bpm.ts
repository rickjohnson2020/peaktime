// YouTube のタイトル・説明文から、ミックスの代表 BPM を読み取る（純粋関数）。
// CLAUDE.md「BPMの抽出」: タイトル → 説明文の順に探す。範囲は範囲のまま返す。80〜200 の範囲外は捨てる。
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

/** bpm は代表値（範囲の中央を四捨五入）。1つの値なら min = max = bpm */
export type ParsedBpm = { bpm: number; min: number; max: number; source: "title" | "description" };

/** BPM の記述1件（単独の値なら lo = hi） */
export type BpmMention = { lo: number; hi: number };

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
 * テキスト中の BPM の記述をすべて集める（範囲は1件として数える。下端・上端は小さい順にそろえる）。
 * 範囲外の値・広すぎる範囲は捨てる。
 */
export function findBpmMentions(text: string): BpmMention[] {
  const mentions: BpmMention[] = [];
  let rest = text;

  // 範囲を先に読み、読んだ部分は消してから単独の値を探す（「130-140 BPM」の「140」を二重に数えない）
  rest = rest.replace(RANGE_RE, (_m, a: string, b: string) => {
    const lo = Math.min(Number(a), Number(b));
    const hi = Math.max(Number(a), Number(b));
    if (inRange(lo) && inRange(hi) && hi - lo <= MAX_RANGE_SPAN) mentions.push({ lo, hi });
    return " ";
  });

  for (const m of rest.matchAll(SINGLE_RE)) {
    const v = Number(m[1]);
    if (inRange(v)) mentions.push({ lo: v, hi: v });
  }
  return mentions;
}

/**
 * ひとつのテキストから BPM を決める。
 * - 記述が1件なら、その範囲（単独の値なら上下が同じ）
 * - 複数あれば（トラックリストなど）、それぞれの中央の中央値を、1つの値として使う
 */
function bpmFromText(text: string): Omit<ParsedBpm, "source"> | null {
  const mentions = findBpmMentions(text);
  if (mentions.length === 0) return null;
  if (mentions.length === 1) {
    const { lo, hi } = mentions[0];
    return { bpm: Math.round((lo + hi) / 2), min: Math.round(lo), max: Math.round(hi) };
  }
  const bpm = Math.round(median(mentions.map((m) => (m.lo + m.hi) / 2)));
  return { bpm, min: bpm, max: bpm };
}

export function parseBpm(title: string, description: string | null | undefined): ParsedBpm | null {
  const fromTitle = bpmFromText(title);
  if (fromTitle) return { ...fromTitle, source: "title" };

  const fromDescription = bpmFromText((description ?? "").slice(0, MAX_DESCRIPTION_LENGTH));
  if (fromDescription) return { ...fromDescription, source: "description" };

  return null;
}

/** 指定した BPM と、BPM の範囲との距離（範囲の中なら0、外なら近いほうの端までの差） */
export function bpmDistance(target: number, min: number, max: number): number {
  if (target < min) return min - target;
  if (target > max) return target - max;
  return 0;
}
