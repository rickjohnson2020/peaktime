"use client";

import { formatClock } from "@/lib/format";
import { useNow } from "@/lib/useNow";

// ヘッダー左上の小さな時計（プロトタイプと同じく、時刻と日付を同じ大きさで並べる）。
// 時刻はクライアントでだけ表示する。サーバー描画とハイドレーション直後は "--:--"。

export function HeaderClock() {
  const now = useNow(1000);

  if (now === null) {
    return <span className="header-clock text-ink">--:--</span>;
  }

  const date = new Date(now);
  const clock = formatClock(date);
  return (
    <time dateTime={date.toISOString()} className="header-clock text-ink">
      {clock.time} {clock.date}
    </time>
  );
}
