-- 曲ライブラリ（DJミックス）のテーブル。スキーマの説明は CLAUDE.md の「曲ライブラリ」を参照。
--
-- 書き込むのは cron ジョブとシードスクリプトだけ（service role キー。RLS をバイパスする）。
-- /api/tracks は anon キーで読むので、RLS で「再生できる曲の読み取り」だけを許可する。

create table public.tracks (
  id              uuid        primary key default gen_random_uuid(),
  youtube_id      text        not null unique,

  -- 動画のメタデータ。YouTube Data API から取得し、死活チェックで更新する。
  -- Staff picks はシード時点で youtube_id / bpm / genre しか持たないことがあるため null を許す。
  title           text,
  channel_title   text,
  duration_sec    integer     check (duration_sec > 0),
  view_count      bigint      check (view_count >= 0),

  -- ミックスの代表BPM。読み取れなければ null（parseBpm と同じく 80〜200 の範囲のみ）
  bpm             integer     check (bpm between 80 and 200),
  bpm_source      text        check (bpm_source in ('title', 'description', 'manual')),

  genre           text        not null
                  check (genre in ('techno', 'hard-techno', 'house', 'tech-house', 'trance', 'drum-and-bass')),

  embeddable      boolean     not null default true,
  is_staff_pick   boolean     not null default false,
  is_hidden       boolean     not null default false,

  -- null は「まだ一度も確認していない」。死活チェックで最優先にする
  last_checked_at timestamptz,
  created_at      timestamptz not null default now(),

  -- BPM があるなら出どころも必ずある（逆も同じ）
  constraint tracks_bpm_source_consistent check ((bpm is null) = (bpm_source is null))
);

comment on table public.tracks is 'BPM付きのDJミックス（YouTube動画）。cronジョブとStaff picksのシードで更新する。';

-- /api/tracks の検索用: ジャンルで絞り、BPMが近い順に取る。再生できる曲だけを対象にする
create index tracks_genre_bpm_idx
  on public.tracks (genre, bpm)
  where embeddable and not is_hidden;

-- 死活チェック用: 確認が古い順（未確認が先頭）に取り出す
create index tracks_last_checked_at_idx
  on public.tracks (last_checked_at asc nulls first);

-- RLS: anon / authenticated は再生できる曲の読み取りだけ。書き込みのポリシーは作らない（= 拒否）
alter table public.tracks enable row level security;

create policy "Playable tracks are readable by everyone"
  on public.tracks
  for select
  to anon, authenticated
  using (embeddable and not is_hidden);

-- テーブルの権限は明示的に付ける。Supabase の「Grant API access to new tables automatically」が
-- オンでもオフでも同じ結果になるように、いったん全部外してから必要なものだけ付ける。
-- （オフのプロジェクトではスキーマの使用権限も付かない場合があるので、それも明示する）
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.tracks from anon, authenticated, service_role;
grant select on public.tracks to anon, authenticated;
grant select, insert, update, delete on public.tracks to service_role;
