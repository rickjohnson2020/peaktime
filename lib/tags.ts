// 細かいジャンルのタグの語彙（CLAUDE.md「ジャンルとBPM帯」）。
// 表記ゆれを防ぐため、ここにある語だけを受け付ける。今は記録だけで、曲を選ぶのには使わない。
// 語を足すときは、CLAUDE.md の振り分けの表も更新する。

export const TAGS = [
  // techno
  "peak-time",
  "driving",
  "hypnotic",
  "dub",
  "acid",
  "minimal",
  "melodic",
  "detroit",
  "raw",
  "hardgroove",
  // hard-techno
  "schranz",
  "industrial",
  // house
  "deep",
  "afro",
  "progressive",
  "disco",
  // trance
  "psytrance",
  // drum-and-bass
  "liquid",
  "jungle",
] as const;
export type Tag = (typeof TAGS)[number];

export function isTag(value: unknown): value is Tag {
  return typeof value === "string" && (TAGS as readonly string[]).includes(value);
}
