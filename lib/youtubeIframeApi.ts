"use client";

// YouTube IFrame Player API のスクリプトを1回だけ読み込み、使えるようになったら YT を返す。
// 何度呼んでも同じ Promise を返す（スクリプトを二重に読み込まない）。

const SCRIPT_URL = "https://www.youtube.com/iframe_api";

let loading: Promise<typeof YT> | null = null;

export function loadYouTubeIframeApi(): Promise<typeof YT> {
  if (typeof window === "undefined") return Promise.reject(new Error("YouTube IFrame API needs a browser"));
  if (window.YT?.Player) return Promise.resolve(window.YT);

  loading ??= new Promise<typeof YT>((resolve, reject) => {
    // API は読み込みが終わると window.onYouTubeIframeAPIReady を呼ぶ。ほかで設定されていても壊さないよう、つなぐ
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT);
    };

    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = () => {
      loading = null; // 次に呼ばれたとき、もう一度試せるようにする
      reject(new Error("Failed to load the YouTube IFrame API"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
  }
}
