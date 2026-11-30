// 「この曲はいらない」と「最近聴いた曲」の一覧（localStorage に保存。CLAUDE.md「最近の曲を localStorage に保存」）。
// - いらない曲: ブラウザ側で曲の一覧から除く（API に送らないので、CDN のキャッシュがよく効く）
// - 最近聴いた曲: 同じミックスばかり流れないように、次の曲を選ぶときに後回しにする

import type { KeyValueStorage } from "./storage";

export const HIDDEN_KEY = "peaktime.hidden.v1";
export const RECENT_KEY = "peaktime.recent.v1";
export const MAX_HIDDEN = 500;
export const MAX_RECENT = 50;

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** 保存されていた値を ID の一覧にする（不正な値は捨て、重複は後のほうを残す） */
export function parseIdList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter((v): v is string => typeof v === "string" && VIDEO_ID.test(v));
  const seen = new Set<string>();
  const result: string[] = [];
  for (let i = ids.length - 1; i >= 0; i--) {
    if (seen.has(ids[i])) continue;
    seen.add(ids[i]);
    result.unshift(ids[i]);
  }
  return result.slice(-max);
}

/** 一覧の最後（いちばん新しい位置）に足す。すでにあれば最後に移す。上限を超えたら古いものから消す */
export function pushId(list: readonly string[], id: string, max: number): string[] {
  return [...list.filter((x) => x !== id), id].slice(-max);
}

export function loadIdList(key: string, max: number, storage: KeyValueStorage | null): string[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(key);
    return text === null ? [] : parseIdList(JSON.parse(text), max);
  } catch {
    return [];
  }
}

export function saveIdList(key: string, list: readonly string[], storage: KeyValueStorage | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
