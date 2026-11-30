// Supabase のテーブルの型。supabase/migrations/ の内容と手で合わせている。
// マイグレーションを変えたら、ここも必ず更新する。
// （将来 Supabase CLI を入れたら `supabase gen types typescript` の出力に置き換えてよい）

export const GENRES = [
  "techno",
  "hard-techno",
  "house",
  "tech-house",
  "trance",
  "drum-and-bass",
] as const;
export type Genre = (typeof GENRES)[number];

export const BPM_SOURCES = ["title", "description", "manual"] as const;
export type BpmSource = (typeof BPM_SOURCES)[number];

export type TrackRow = {
  id: string;
  youtube_id: string;
  title: string | null;
  channel_title: string | null;
  duration_sec: number | null;
  view_count: number | null;
  /** 表示用の代表値（範囲の中央） */
  bpm: number | null;
  /** BPM の範囲。1つの値なら bpm と同じ */
  bpm_min: number | null;
  bpm_max: number | null;
  bpm_source: BpmSource | null;
  genre: Genre;
  /** 細かいジャンル（語彙は lib/tags.ts） */
  tags: string[];
  embeddable: boolean;
  is_staff_pick: boolean;
  is_hidden: boolean;
  last_checked_at: string | null;
  created_at: string;
};

// insert / upsert 時: デフォルト値や null 許容のあるカラムは省略できる
export type TrackInsert = Pick<TrackRow, "youtube_id" | "genre"> &
  Partial<Omit<TrackRow, "youtube_id" | "genre">>;

export type TrackUpdate = Partial<TrackRow>;

export type Database = {
  public: {
    Tables: {
      tracks: {
        Row: TrackRow;
        Insert: TrackInsert;
        Update: TrackUpdate;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
