// YouTube IFrame Player API のスクリプトを1回だけ読み込み、使えるようになったら YT を返す。
// 何度呼んでも同じ Promise を返す（スクリプトを二重に読み込まない）。
// タイマーの画面は、HTML の時点でこのスクリプトを読み込み始める（app/page.tsx の preinit）。その場合はタグを足さずに、完了を待つ。

export const YOUTUBE_IFRAME_API_URL = "https://www.youtube.com/iframe_api";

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

    // すでに読み込み中（preinit で HTML に入っている）なら、完了の通知（onYouTubeIframeAPIReady）を待つだけ
    if (document.querySelector(`script[src="${YOUTUBE_IFRAME_API_URL}"]`)) return;

    const script = document.createElement("script");
    script.src = YOUTUBE_IFRAME_API_URL;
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
