"use client";

import { useCallback, useSyncExternalStore } from "react";

// 全画面の状態と切り替え。iPhone の Safari のように対応していないブラウザでは supported が false になる。

function subscribe(listener: () => void) {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

const getIsFullscreen = () => document.fullscreenElement !== null;
const getSupported = () => document.fullscreenEnabled === true;
const serverFalse = () => false;

export function useFullscreen() {
  const isFullscreen = useSyncExternalStore(subscribe, getIsFullscreen, serverFalse);
  // 対応しているかは変わらないので、購読はしない
  const supported = useSyncExternalStore(noopSubscribe, getSupported, serverFalse);

  const toggle = useCallback(() => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      else void document.documentElement.requestFullscreen().catch(() => {});
    } catch {
      // 対応していない環境では何もしない
    }
  }, []);

  return { isFullscreen, supported, toggle };
}

function noopSubscribe() {
  return () => {};
}
