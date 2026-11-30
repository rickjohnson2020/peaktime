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
