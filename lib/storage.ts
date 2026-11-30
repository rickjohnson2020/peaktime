// localStorage への保存と読み込み。
// プライベートモードや容量超過、ストレージが無効な環境では例外が出るので、すべて try/catch で囲む。
// 失敗しても画面は動き続ける（その場合、設定はリロードで初期値に戻る）。

import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./settings";

/** キーにはアプリ名と形式のバージョンを入れる（形式を変えるときは v2 にして移行する） */
export const SETTINGS_KEY = "peaktime.settings.v1";

/** 最小限のストレージの形（テストで差し替えられるように） */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Safari のプライベートモードなど、アクセスしただけで例外になる環境がある
    return null;
  }
}

export function loadSettings(storage: KeyValueStorage | null = defaultStorage()): Settings {
  if (!storage) return DEFAULT_SETTINGS;
  try {
    const text = storage.getItem(SETTINGS_KEY);
    return text === null ? DEFAULT_SETTINGS : parseSettings(JSON.parse(text));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** 保存できたら true */
export function saveSettings(
  settings: Settings,
  storage: KeyValueStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
