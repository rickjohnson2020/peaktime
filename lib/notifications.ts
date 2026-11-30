// ブラウザ通知。
// 許可を求めるのは、ユーザーが設定でオンにしたとき（ユーザー操作の中）だけにする。

export type NotificationAvailability = "granted" | "denied" | "unsupported";

/** 許可を求め、結果を返す。すでに決まっていればダイアログは出ない */
export async function requestNotificationPermission(): Promise<NotificationAvailability> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    return (await Notification.requestPermission()) === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

/**
 * 通知を出す。許可されていない・使えない環境では何もしない。
 * タブを見ているときはチャイムと画面で十分なので、呼び出し側でタブが隠れているときだけ呼ぶ。
 */
export function showNotification(title: string, body: string, options: { silent: boolean }): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    // 同じ tag の通知は置き換わるので、通知が溜まっていかない。
    // チャイムが鳴るときは、通知の音を重ねない（silent）
    new Notification(title, { body, tag: "peaktime-phase", silent: options.silent });
  } catch {
    // Android の Chrome などは new Notification() に対応していない（Service Worker が必要。PWA 化の 5.1 で対応）
  }
}
