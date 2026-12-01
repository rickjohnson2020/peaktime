import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

// 検索エンジン向け。ページはすべて公開してよい。API（曲の一覧・cron）は検索結果に出す必要がないので除く
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
