"use client";

import { useEffect } from "react";

// タイマーの動作中に、画面がスリープしないようにする（Screen Wake Lock API）。
// タブを離れるとブラウザが自動で解除するので、戻ってきたときに取り直す。
// 対応していないブラウザや、取得に失敗したときは何もしない（タイマーには影響しない）。

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) void lock.release();
        else sentinel = lock;
      } catch {
        // 省電力モードなどで拒否されることがある
      }
    };

    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {});
    };
  }, [active]);
}
