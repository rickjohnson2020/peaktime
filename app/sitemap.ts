import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

// 検索エンジン向けのページの一覧
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/privacy", "/terms"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
