"use client";

import { useSyncExternalStore } from "react";

// 画面の描画用の「現在時刻」。一定間隔で更新し、使っているコンポーネントだけを再描画する。
// タイマーの正しさは endAt で保つので、ここの更新が遅れても表示が一瞬ずれるだけ。
//
// サーバー描画（静的生成）では null を返す。時刻に依存する表示はクライアントで初めて出すので、
// ハイドレーションの不一致が起きない。

const stores = new Map<number, ReturnType<typeof createStore>>();

function createStore(intervalMs: number) {
  let current = Date.now();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | null = null;

  const update = () => {
    current = Date.now();
    listeners.forEach((l) => l());
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (timer === null) {
        update();
        timer = setInterval(update, intervalMs);
        // バックグラウンドから戻ったら、次の間隔を待たずにすぐ更新する
        document.addEventListener("visibilitychange", update);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer !== null) {
          clearInterval(timer);
          timer = null;
          document.removeEventListener("visibilitychange", update);
        }
      };
    },
    getSnapshot: () => current,
  };
}

function getStore(intervalMs: number) {
  let store = stores.get(intervalMs);
  if (!store) {
    store = createStore(intervalMs);
    stores.set(intervalMs, store);
  }
  return store;
}

const getServerSnapshot = () => null;

/** 現在時刻（ms）。サーバー描画中と、ハイドレーション直後の1回目は null */
export function useNow(intervalMs: number): number | null {
  const store = getStore(intervalMs);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
}
