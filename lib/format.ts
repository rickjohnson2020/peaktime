// 表示用の整形（純粋関数）

/**
 * 残り時間を "MM:SS" にする。秒は切り上げる（残り 0.2 秒なら "00:01"）。
 * 90分のセッションもあるので、分は 60 以上もそのまま表示する（"90:00"）。
 */
export function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/**
 * スクリーンリーダーで読み上げる「残り何分」。分は切り上げる。
 * この値が変わったときだけ読み上げられるので、読み上げは1分に1回になる。
 */
export function remainingMinutes(ms: number): number {
  return Math.max(0, Math.ceil(ms / 60_000));
}

/** 進捗リングに使う「残りの割合」（1 = 満タン、0 = 終了） */
export function remainingFraction(remainingMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.min(1, Math.max(0, remainingMs / durationMs));
}

/**
 * ヘッダーの時計（例: "09:41  Mon, Nov 30"）。
 * UI は英語なので、曜日と月は英語で出す。時刻の 12/24 時間表記は "en" の既定に任せず 24 時間にそろえる。
 */
export function formatClock(date: Date): { time: string; date: string } {
  return {
    time: date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
    date: date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
  };
}
