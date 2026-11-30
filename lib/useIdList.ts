"use client";

import { useSyncExternalStore } from "react";

import { loadIdList, pushId, saveIdList } from "./trackLists";

// localStorage に保存する ID の一覧のストア（いらない曲・最近聴いた曲）。
// サーバー描画とハイドレーションの間は空の一覧を使い、その直後に保存された値へ切り替わる。

const EMPTY: readonly string[] = [];

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function createIdListStore(key: string, max: number) {
  let current: readonly string[] | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key) return;
    current = loadIdList(key, max, browserStorage());
    emit();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (listeners.size === 1) window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  };
  const getSnapshot = () => (current ??= loadIdList(key, max, browserStorage()));
  const getServerSnapshot = () => EMPTY;

  return {
    /** 今の一覧（イベントハンドラなど、描画の外で読む用） */
    get: getSnapshot,
    add(id: string) {
      current = pushId(getSnapshot(), id, max);
      saveIdList(key, current, browserStorage());
      emit();
    },
    useList(): readonly string[] {
      return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    },
  };
}
