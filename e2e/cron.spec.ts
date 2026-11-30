import { expect, test } from "@playwright/test";

// cron ルートは Authorization: Bearer ${CRON_SECRET} がなければ拒否する（CLAUDE.md）。
// YouTube や Supabase には到達しない（認証で止まる）ので、クォータは使わない。
test("取り込みジョブは、認証のないリクエストを拒否する", async ({ request }) => {
  const noHeader = await request.get("/api/cron/ingest");
  expect(noHeader.status()).toBe(401);

  const wrong = await request.get("/api/cron/ingest", {
    headers: { authorization: "Bearer test-wrong-secret" },
  });
  expect(wrong.status()).toBe(401);
  expect(await wrong.json()).toEqual({ error: "Unauthorized" });
});

test("死活チェックジョブも、認証のないリクエストを拒否する", async ({ request }) => {
  expect((await request.get("/api/cron/health")).status()).toBe(401);
  const wrong = await request.get("/api/cron/health", { headers: { authorization: "Bearer test-wrong-secret" } });
  expect(wrong.status()).toBe(401);
});

test("曲取得 API は、不正なパラメータを 400 で拒否する", async ({ request }) => {
  const res = await request.get("/api/tracks?bpm=abc&genre=techno");
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toContain("bpm");
  expect((await request.get("/api/tracks?bpm=140&genre=dubstep")).status()).toBe(400);
});
