import type { MetadataRoute } from "next";

import { copy } from "@/lib/copy";

// PWA のマニフェスト（TASKS.md 5.1）。ホーム画面に追加すると、ブラウザの枠なしのアプリとして開く。
// アイコンは public/icons/*.svg から `npm run images` で作る。
// オフラインでは YouTube を再生できないので、Service Worker は置かない（ホーム画面への追加には不要）。

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: copy.appName,
    short_name: copy.appName,
    description: copy.description,
    start_url: "/",
    display: "standalone",
    background_color: "#0a0e1a",
    theme_color: "#0a0e1a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
