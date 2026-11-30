// 死活チェックジョブ（毎日 Vercel Cron から呼ばれる）。CLAUDE.md「死活チェック」。
// 認証: Authorization: Bearer ${CRON_SECRET}。古い順に再確認するので、何度実行しても問題ない。
//
// 手動実行:
//   curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/health"

import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { runHealthCheck } from "@/lib/health";
import { getServiceClient } from "@/lib/supabase";
import { createHealthStore } from "@/lib/trackStore";
import { getVideos } from "@/lib/youtube";

export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({ error: "Missing environment variable: YOUTUBE_API_KEY" }, { status: 500 });
  }

  const summary = await runHealthCheck({
    youtube: { getVideos: (ids) => getVideos(ids, apiKey) },
    store: createHealthStore(getServiceClient()),
    now: () => new Date(),
    log: (message, data) => console.log(JSON.stringify({ job: "health", message, ...((data as object) ?? {}) })),
  });

  return Response.json(summary);
}
