// サーバー専用の Supabase クライアント。
// service role キーは RLS をバイパスするので、ブラウザに絶対に渡さない。
// "server-only" により、クライアントコンポーネントから import するとビルドが失敗する。
import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";

export type ServerSupabaseClient = SupabaseClient<Database>;

/**
 * 用途ごとのクライアント。
 * - `service`: cron ジョブ・シードスクリプト用（読み書き可、RLS バイパス）
 * - `anon`: /api/tracks の読み取り用（RLS で再生できる曲だけ見える）
 */
export type SupabaseRole = "service" | "anon";

const KEY_ENV_NAME = {
  service: "SUPABASE_SERVICE_ROLE_KEY",
  anon: "SUPABASE_ANON_KEY",
} as const satisfies Record<SupabaseRole, string>;

type Env = Readonly<Record<string, string | undefined>>;

/** 環境変数から接続情報を読む。足りなければ、どの変数が足りないかを書いたエラーを投げる */
export function readSupabaseConfig(role: SupabaseRole, env: Env = process.env) {
  const keyName = KEY_ENV_NAME[role];
  const url = env.SUPABASE_URL?.trim();
  const key = env[keyName]?.trim();

  const missing = [!url && "SUPABASE_URL", !key && keyName].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variable(s): ${missing.join(", ")}. See .env.example.`,
    );
  }
  return { url: url!, key: key! };
}

/** 新しいクライアントを作る（テストやスクリプトで env を差し替えたいとき用） */
export function createSupabaseClient(
  role: SupabaseRole,
  env: Env = process.env,
): ServerSupabaseClient {
  const { url, key } = readSupabaseConfig(role, env);
  return createClient<Database>(url, key, {
    // サーバーではユーザーのログイン状態を持たない
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// 同じプロセス内ではクライアントを使い回す
const cache: Partial<Record<SupabaseRole, ServerSupabaseClient>> = {};

/** cron ジョブ・シードスクリプト用（読み書き可） */
export function getServiceClient(): ServerSupabaseClient {
  return (cache.service ??= createSupabaseClient("service"));
}

/** /api/tracks の読み取り用 */
export function getAnonClient(): ServerSupabaseClient {
  return (cache.anon ??= createSupabaseClient("anon"));
}
