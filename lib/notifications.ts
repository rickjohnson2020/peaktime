// ブラウザ通知の許可。通知を送る処理は Phase 1.4 で足す。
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
