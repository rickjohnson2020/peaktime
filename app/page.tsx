import { preconnect, preinit } from "react-dom";

import { TimerScreen } from "@/components/TimerScreen";
import { YOUTUBE_IFRAME_API_URL } from "@/lib/youtubeIframeApi";

export default function Home() {
  // YouTube プレーヤーの準備を、HTML を読んだ時点から始める（TASKS.md 3.4: クイックスタートを押して3秒以内に鳴らす）。
  // プレーヤーの準備ができる前に押されると、準備を待つぶん鳴るのが遅れ、iPhone では操作の外になって自動再生も止められる。
  // YouTube に接続するのはタイマーの画面だけにする（About やプライバシーポリシーのページでは読み込まない）
  preconnect("https://www.youtube.com");
  preconnect("https://i.ytimg.com");
  preinit(YOUTUBE_IFRAME_API_URL, { as: "script" });
  return <TimerScreen />;
}
