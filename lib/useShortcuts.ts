"use client";

import { useEffect, useRef } from "react";

import { shortcutFor, type ShortcutAction } from "./shortcuts";

// キーボードショートカットを登録する。どのキーがどの操作かは lib/shortcuts.ts（純粋関数）で決める。

export function useShortcuts(handlers: Record<ShortcutAction, () => void>): void {
  // 毎回の描画でハンドラが新しくなっても、リスナーを付け直さないようにする
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      const action = shortcutFor({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        repeat: e.repeat,
        targetTag: target?.tagName ?? "",
        targetIsContentEditable: target?.isContentEditable ?? false,
      });
      if (!action) return;
      e.preventDefault(); // Space でページがスクロールしないように
      latest.current[action]();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}
