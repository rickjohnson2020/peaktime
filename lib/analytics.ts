"use client";

import { track } from "@vercel/analytics";

import type { QuickStartPreset } from "./quickStart";

// アクセス解析のイベント（TASKS.md 5.3）。Vercel Web Analytics（Cookie なし・個人を特定しない）。
// 送るイベントはここに並べたものだけにする（Privacy のページの「Analytics」に書いた内容と食い違わないように）。
// 曲名や BPM の細かい値など、行動を細かく追えるものは送らない。

export type AnalyticsEvent =
  | { name: "session_start"; props: { source: "start" | "quick_start"; build_up: boolean } }
  | { name: "quick_start"; props: { preset: QuickStartPreset["id"] } }
  | { name: "build_up_enabled"; props?: undefined }
  | { name: "mix_skipped"; props: { reason: "next" | "not_for_me" } };

export function trackEvent(event: AnalyticsEvent): void {
  try {
    track(event.name, event.props);
  } catch {
    // 解析が失敗しても、アプリの動作には影響させない
  }
}
