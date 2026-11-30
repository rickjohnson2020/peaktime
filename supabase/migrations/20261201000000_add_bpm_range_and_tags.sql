-- BPM を範囲で持てるようにし、細かいジャンルのタグを足す（CLAUDE.md「BPMは範囲で持ち、選ぶときは1つの数字」）。
-- - bpm_min / bpm_max: BPM の範囲。1つの値しか分からないものは上下を同じ値にする。
-- - bpm: 表示用の代表値（範囲の中央）として残す。
-- - tags: 細かいジャンル（語彙は lib/tags.ts）。記録だけで、今は選ぶのに使わない。

alter table public.tracks
  add column bpm_min integer,
  add column bpm_max integer,
  add column tags    text[] not null default '{}';

-- 既存の行: 範囲を代表値で埋める
update public.tracks set bpm_min = bpm, bpm_max = bpm where bpm is not null;

-- BPM がない行は範囲もない。ある行は、80〜200 の範囲で、下端 ≦ 代表値 ≦ 上端
alter table public.tracks
  add constraint tracks_bpm_range_valid check (
    (bpm is null and bpm_min is null and bpm_max is null)
    or (
      bpm is not null and bpm_min is not null and bpm_max is not null
      and bpm_min between 80 and 200
      and bpm_max between 80 and 200
      and bpm_min <= bpm and bpm <= bpm_max
    )
  );

-- 曲の検索は「ジャンル + 範囲の重なり」で行うので、インデックスを範囲の列にする
drop index if exists public.tracks_genre_bpm_idx;
create index tracks_genre_bpm_range_idx
  on public.tracks (genre, bpm_min, bpm_max)
  where embeddable and not is_hidden;

-- 新しい列にも、テーブルに付けた権限がそのまま効く（列ごとの GRANT は使っていない）
