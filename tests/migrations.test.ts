import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// supabase/migrations/ のSQLを、新しい空のDB（PGlite = WASM版Postgres）に順番に適用して確認する。
// Supabase と同じく anon / authenticated / service_role のロールを先に用意する。
// 「Grant API access to new tables automatically」をオフにしたプロジェクトを想定し、
// スキーマ・テーブルの権限は一切付けない（権限はマイグレーション自身が付ける必要がある）。

const MIGRATIONS_DIR = path.join(process.cwd(), "supabase", "migrations");

const SUPABASE_LIKE_SETUP = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  -- Postgres 15 以降と同じく、public スキーマの使用権限を誰にも与えない状態から始める
  revoke all on schema public from public;
`;

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_LIKE_SETUP);
  for (const file of migrationFiles()) {
    await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  }
}, 60_000);

afterAll(async () => {
  await db?.close();
});

async function insertTrack(values: Record<string, unknown>) {
  const cols = Object.keys(values);
  const params = cols.map((_, i) => `$${i + 1}`).join(", ");
  await db.query(
    `insert into public.tracks (${cols.join(", ")}) values (${params})`,
    Object.values(values),
  );
}

/** 指定したロールで実行する（終わったら元に戻す） */
async function asRole<T>(role: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

describe("supabase/migrations", () => {
  it("マイグレーションファイルが1つ以上あり、Supabase CLI の命名規則に沿っている", () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(f).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it("(genre, bpm_min, bpm_max) の部分インデックスがあり、古い (genre, bpm) のインデックスはない", async () => {
    const { rows } = await db.query<{ indexname: string; indexdef: string }>(
      `select indexname, indexdef from pg_indexes
        where tablename = 'tracks' and indexname like 'tracks_genre_bpm%'`,
    );
    expect(rows.map((r) => r.indexname)).toEqual(["tracks_genre_bpm_range_idx"]);
    expect(rows[0].indexdef).toMatch(/\(genre, bpm_min, bpm_max\)/);
    expect(rows[0].indexdef).toMatch(/WHERE \(embeddable AND \(NOT is_hidden\)\)/);
  });

  it("最小限の値で insert でき、デフォルト値が入る", async () => {
    await insertTrack({ youtube_id: "defaults-01", genre: "techno" });
    const { rows } = await db.query<Record<string, unknown>>(
      `select * from public.tracks where youtube_id = 'defaults-01'`,
    );
    expect(rows[0]).toMatchObject({
      embeddable: true,
      is_staff_pick: false,
      is_hidden: false,
      bpm: null,
      last_checked_at: null,
    });
    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it("BPM の範囲とタグを保存できる（タグの初期値は空の配列）", async () => {
    await insertTrack({
      youtube_id: "range-01",
      genre: "hard-techno",
      bpm: 151,
      bpm_min: 147,
      bpm_max: 155,
      bpm_source: "manual",
      tags: ["hardgroove"],
    });
    await insertTrack({ youtube_id: "range-02", genre: "techno" });
    const { rows } = await db.query<{ youtube_id: string; bpm_min: number | null; tags: string[] }>(
      `select youtube_id, bpm_min, tags from public.tracks where youtube_id in ('range-01', 'range-02') order by youtube_id`,
    );
    expect(rows).toEqual([
      { youtube_id: "range-01", bpm_min: 147, tags: ["hardgroove"] },
      { youtube_id: "range-02", bpm_min: null, tags: [] },
    ]);
  });

  it("youtube_id の重複を拒否する", async () => {
    await insertTrack({ youtube_id: "dup-01", genre: "house" });
    await expect(insertTrack({ youtube_id: "dup-01", genre: "house" })).rejects.toThrow(
      /unique/i,
    );
  });

  it.each([
    ["未知のジャンル", { genre: "dubstep" }],
    ["BPM が範囲外", { genre: "techno", bpm: 2024, bpm_min: 2024, bpm_max: 2024, bpm_source: "title" }],
    ["BPM があるのに出どころがない", { genre: "techno", bpm: 140, bpm_min: 140, bpm_max: 140 }],
    ["BPM があるのに範囲がない", { genre: "techno", bpm: 140, bpm_source: "title" }],
    ["範囲があるのに BPM がない", { genre: "techno", bpm_min: 140, bpm_max: 150 }],
    ["下端が上端より大きい", { genre: "techno", bpm: 145, bpm_min: 150, bpm_max: 140, bpm_source: "manual" }],
    ["代表値が範囲の外", { genre: "techno", bpm: 160, bpm_min: 147, bpm_max: 155, bpm_source: "manual" }],
    ["出どころがあるのに BPM がない", { genre: "techno", bpm_source: "manual" }],
    ["未知の出どころ", { genre: "techno", bpm: 140, bpm_min: 140, bpm_max: 140, bpm_source: "guess" }],
    ["長さが0", { genre: "techno", duration_sec: 0 }],
  ])("不正な値を拒否する: %s", async (label, values) => {
    await expect(insertTrack({ youtube_id: `invalid-${label}`, ...values })).rejects.toThrow(
      /check constraint/i,
    );
  });

  it("anon には再生できる曲だけが見え、書き込みはできない", async () => {
    await insertTrack({
      youtube_id: "rls-visible",
      genre: "trance",
      bpm: 138,
      bpm_min: 138,
      bpm_max: 138,
      bpm_source: "title",
    });
    await insertTrack({ youtube_id: "rls-hidden", genre: "trance", is_hidden: true });
    await insertTrack({ youtube_id: "rls-blocked", genre: "trance", embeddable: false });

    const ids = await asRole("anon", async () => {
      const { rows } = await db.query<{ youtube_id: string }>(
        `select youtube_id from public.tracks where genre = 'trance' order by youtube_id`,
      );
      return rows.map((r) => r.youtube_id);
    });
    expect(ids).toEqual(["rls-visible"]);

    await expect(
      asRole("anon", () => insertTrack({ youtube_id: "rls-anon-insert", genre: "trance" })),
    ).rejects.toThrow(/permission denied/i);
    await expect(
      asRole("anon", () => db.exec(`update public.tracks set is_hidden = false`)),
    ).rejects.toThrow(/permission denied/i);
  });

  it("anon / authenticated に付いている権限は SELECT だけ", async () => {
    const { rows } = await db.query<{ grantee: string; privilege_type: string }>(
      `select grantee, privilege_type from information_schema.role_table_grants
        where table_name = 'tracks' and grantee in ('anon', 'authenticated')
        order by grantee, privilege_type`,
    );
    expect(rows).toEqual([
      { grantee: "anon", privilege_type: "SELECT" },
      { grantee: "authenticated", privilege_type: "SELECT" },
    ]);
  });

  it("service_role は非表示の曲も含めて読み書きできる", async () => {
    const count = await asRole("service_role", async () => {
      await insertTrack({ youtube_id: "service-insert", genre: "trance", is_hidden: true });
      const { rows } = await db.query<{ n: number }>(
        `select count(*)::int as n from public.tracks where genre = 'trance'`,
      );
      return rows[0].n;
    });
    expect(count).toBe(4);
  });
});

describe("20261201000000_add_bpm_range_and_tags（既存の行の移行）", () => {
  it("既存の行の範囲を代表値で埋め、BPM のない行は範囲も null のまま", async () => {
    const fresh = new PGlite();
    await fresh.exec(SUPABASE_LIKE_SETUP);
    const [first, ...rest] = migrationFiles();
    await fresh.exec(readFileSync(path.join(MIGRATIONS_DIR, first), "utf8"));

    // 範囲の列ができる前の形で入れておく
    await fresh.exec(`
      insert into public.tracks (youtube_id, genre, bpm, bpm_source) values ('old-1', 'techno', 140, 'title');
      insert into public.tracks (youtube_id, genre) values ('old-2', 'house');
    `);
    for (const file of rest) await fresh.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));

    const { rows } = await fresh.query(
      `select youtube_id, bpm, bpm_min, bpm_max, tags from public.tracks order by youtube_id`,
    );
    expect(rows).toEqual([
      { youtube_id: "old-1", bpm: 140, bpm_min: 140, bpm_max: 140, tags: [] },
      { youtube_id: "old-2", bpm: null, bpm_min: null, bpm_max: null, tags: [] },
    ]);
    await fresh.close();
  }, 60_000);
});
