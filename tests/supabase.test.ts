import { describe, expect, expectTypeOf, it } from "vitest";

import type { Genre } from "@/lib/database.types";
import { createSupabaseClient, readSupabaseConfig } from "@/lib/supabase";

const env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
};

describe("readSupabaseConfig", () => {
  it("用途に応じたキーを返す", () => {
    expect(readSupabaseConfig("anon", env)).toEqual({
      url: "https://example.supabase.co",
      key: "test-anon-key",
    });
    expect(readSupabaseConfig("service", env).key).toBe("test-service-role-key");
  });

  it("前後の空白を取り除く", () => {
    const config = readSupabaseConfig("anon", {
      ...env,
      SUPABASE_URL: "  https://example.supabase.co\n",
    });
    expect(config.url).toBe("https://example.supabase.co");
  });

  it("足りない変数の名前をエラーに含める", () => {
    expect(() =>
      readSupabaseConfig("service", { SUPABASE_URL: "https://example.supabase.co" }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(() => readSupabaseConfig("anon", {})).toThrow(/SUPABASE_URL, SUPABASE_ANON_KEY/);
  });

  it("空文字は未設定として扱う（.env.example をコピーしただけの状態）", () => {
    expect(() =>
      readSupabaseConfig("anon", { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" }),
    ).toThrow(/Missing/);
  });

  it("anon の読み取りに service role キーを流用しない", () => {
    expect(() =>
      readSupabaseConfig("anon", {
        SUPABASE_URL: env.SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
      }),
    ).toThrow(/SUPABASE_ANON_KEY/);
  });
});

describe("createSupabaseClient", () => {
  it("通信せずにクライアントを作れる", () => {
    const client = createSupabaseClient("anon", env);
    expect(typeof client.from).toBe("function");
  });

  // 型レベルの確認（npm run typecheck で検査される）。クエリは await しないので通信しない
  it("tracks テーブルの型がクエリに効いている", () => {
    const client = createSupabaseClient("anon", env);
    const query = client.from("tracks").select("youtube_id, bpm, genre").eq("genre", "techno");
    expect(query).toBeDefined();
    expectTypeOf<Awaited<typeof query>["data"]>().toEqualTypeOf<
      { youtube_id: string; bpm: number | null; genre: Genre }[] | null
    >();

    // @ts-expect-error 存在しないテーブルは型エラーになる
    client.from("no_such_table");
  });
});
