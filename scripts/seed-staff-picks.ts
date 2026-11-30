// Staff picks を data/staff-picks.json から tracks に保存する（CLAUDE.md「手動キュレーション」）。
//
//   npm run seed:staff-picks            # 保存する
//   npm run seed:staff-picks -- --dry   # 何が保存されるかだけ表示する（書き込まない）
//
// data/staff-picks.json の形（youtube_id には URL も書ける。bpm は1つの値か [下端, 上端]。tags は任意）:
//   [{ "youtube_id": "dQw4w9WgXcQ", "bpm": [147, 155], "genre": "hard-techno", "tags": ["hardgroove"] }]
//
// - 何度実行しても同じ結果になる（youtube_id が同じ行は上書きする）。
// - JSON から外した曲は、行は残して is_staff_pick だけ false に戻す。
// - YouTube Data API の videos.list でタイトルなどを取得する（50件ごとに1ユニット）。

import { readFileSync } from "node:fs";
import path from "node:path";

import { parseStaffPicks, staffPickRow } from "@/lib/staffPicks";
import { getServiceClient } from "@/lib/supabase";
import { getVideos, type VideoInfo } from "@/lib/youtube";

async function main() {
  const dryRun = process.argv.includes("--dry");
  const file = path.join(process.cwd(), "data", "staff-picks.json");
  const parsed = parseStaffPicks(JSON.parse(readFileSync(file, "utf8")));
  if ("errors" in parsed) {
    console.error(`data/staff-picks.json has errors:\n- ${parsed.errors.join("\n- ")}`);
    process.exit(1);
  }
  const { picks } = parsed;

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) throw new Error("Missing environment variable: YOUTUBE_API_KEY");

  const videos: VideoInfo[] = [];
  for (let i = 0; i < picks.length; i += 50) {
    videos.push(...(await getVideos(picks.slice(i, i + 50).map((p) => p.youtube_id), apiKey)));
  }
  const byId = new Map(videos.map((v) => [v.id, v]));
  const checkedAt = new Date().toISOString();
  const rows = picks.map((p) => staffPickRow(p, byId.get(p.youtube_id), checkedAt));

  for (const row of rows) {
    const status = !byId.has(row.youtube_id) ? "NOT FOUND (deleted or wrong id)" : row.embeddable ? "ok" : "NOT PLAYABLE (not embeddable / not public)";
    const bpm = row.bpm_min === row.bpm_max ? `${row.bpm}` : `${row.bpm_min}-${row.bpm_max}`;
    console.log(`${bpm.padEnd(7)} ${row.genre.padEnd(13)} ${row.youtube_id}  ${status}  ${row.title ?? ""}`);
  }
  if (dryRun) {
    console.log(`\n--dry: ${rows.length} staff picks would be saved (nothing written)`);
    return;
  }

  const client = getServiceClient();
  if (rows.length > 0) {
    const { error } = await client.from("tracks").upsert(rows, { onConflict: "youtube_id" });
    if (error) throw new Error(`Failed to save staff picks: ${error.message}`);
  }

  // JSON から外した曲は、Staff picks の印だけ外す
  const keep = picks.map((p) => p.youtube_id);
  let unmark = client.from("tracks").update({ is_staff_pick: false }).eq("is_staff_pick", true);
  if (keep.length > 0) unmark = unmark.not("youtube_id", "in", `(${keep.join(",")})`);
  const { data: unmarked, error: unmarkError } = await unmark.select("youtube_id");
  if (unmarkError) throw new Error(`Failed to unmark old staff picks: ${unmarkError.message}`);

  console.log(`\nSaved ${rows.length} staff picks. Unmarked ${unmarked.length} that are no longer in the file.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
