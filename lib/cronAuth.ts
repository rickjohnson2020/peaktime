// cron ルートの認証（CLAUDE.md: Authorization: Bearer ${CRON_SECRET} がないリクエストは拒否する）。
// Vercel Cron は、環境変数 CRON_SECRET が設定されていれば、このヘッダーを自動で付けて呼ぶ。

import { timingSafeEqual } from "node:crypto";

/**
 * 認証できたら true。CRON_SECRET が未設定（空）のときは、どんなリクエストも拒否する
 * （設定し忘れたまま公開しても、誰でも実行できる状態にならないように）。
 */
export function isAuthorizedCronRequest(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(authorization);
  // 長さが違うと timingSafeEqual は例外を投げるので先に比べる（長さはどのみち推測できる情報）
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
