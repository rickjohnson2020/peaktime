"use client";

import { useCallback, useSyncExternalStore } from "react";

import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from "./settings";
import { loadSettings, saveSettings, SETTINGS_KEY } from "./storage";

// 設定のストア。localStorage はブラウザにしかないので、
// サーバー描画とハイドレーションの間は初期値を使い、その直後に保存された値へ切り替わる。
// 別のタブで設定を変えたときも、storage イベントで追従する。

let current: Settings | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function onStorage(e: StorageEvent) {
  if (e.key !== SETTINGS_KEY) return;
  current = loadSettings();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): Settings {
  // 初回だけ読み込み、以後は同じオブジェクトを返す（変わったときだけ新しいオブジェクトになる）
  current ??= loadSettings();
  return current;
}

const getServerSnapshot = () => DEFAULT_SETTINGS;

function setSettings(next: Settings) {
  if (next === current) return;
  current = next;
  saveSettings(next);
  emit();
}

export function useSettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const update = useCallback(
    (change: Partial<Settings> | ((prev: Settings) => Settings)) => {
      const prev = getSnapshot();
      // ジャンルを変えて BPM が範囲の外になったら、範囲の中の近い値に寄せる
      setSettings(normalizeSettings(typeof change === "function" ? change(prev) : { ...prev, ...change }));
    },
    [],
  );
  return [settings, update] as const;
}
