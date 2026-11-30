// 取り込みジョブ（毎日 Vercel Cron から呼ばれる）。CLAUDE.md「取り込みジョブ」。
// 認証: Authorization: Bearer ${CRON_SECRET}。何度実行しても結果が同じ（既存の行は上書きしない）。
//
// 手動実行: ?band=140&genre=techno を付けると、その組み合わせだけを検索する。
//   curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/ingest?band=140&genre=techno"

import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { runIngest } from "@/lib/ingest";
import { combosForDay, dayIndex, parseComboParams, SEARCHES_PER_DAY } from "@/lib/rotation";
import { getServiceClient } from "@/lib/supabase";
import { createTrackStore } from "@/lib/trackStore";
import { getVideos, searchVideoIds } from "@/lib/youtube";

// 30回の検索と videos.list を順に呼ぶので、余裕を持たせる（秒）
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({ error: "Missing environment variable: YOUTUBE_API_KEY" }, { status: 500 });
  }

  const url = new URL(request.url);
  let combos;
  try {
    const manual = parseComboParams(url.searchParams.get("band"), url.searchParams.get("genre"));
    combos = manual ? [manual] : combosForDay(dayIndex(new Date()), SEARCHES_PER_DAY);
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }

  const summary = await runIngest({
    combos,
    youtube: {
      searchVideoIds: (query) => searchVideoIds(query, apiKey),
      getVideos: (ids) => getVideos(ids, apiKey),
    },
    store: createTrackStore(getServiceClient()),
    now: () => new Date(),
    // Vercel のログで追えるよう、1行の JSON で出す
    log: (message, data) => console.log(JSON.stringify({ job: "ingest", message, ...((data as object) ?? {}) })),
  });

  return Response.json(summary);
}
