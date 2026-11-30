// キーボードショートカット（純粋関数）: Space 開始/一時停止、N スキップ、R リセット、F 全画面。

export type ShortcutAction = "toggle" | "skip" | "reset" | "fullscreen";

export type KeyInput = {
  key: string;
  /** 修飾キー。Cmd+R（再読み込み）などのブラウザの操作を奪わないよう、押されていたら無視する */
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  /** 長押しによる繰り返し入力 */
  repeat: boolean;
  /** イベントの発生元の要素のタグ名（大文字） */
  targetTag: string;
  targetIsContentEditable: boolean;
};

const TEXT_INPUT_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

/** キー入力に対応するショートカット。対応しなければ null */
export function shortcutFor(input: KeyInput): ShortcutAction | null {
  if (input.metaKey || input.ctrlKey || input.altKey || input.repeat) return null;
  // 入力欄・選択肢・スライダーを操作しているときは、文字入力やキー操作を優先する
  if (TEXT_INPUT_TAGS.has(input.targetTag) || input.targetIsContentEditable) return null;

  switch (input.key) {
    case " ":
      // ボタンにフォーカスがあるときは、Space はそのボタンを押す操作（ブラウザの標準）に任せる。
      // ここでも反応すると、2回操作したことになる
      return input.targetTag === "BUTTON" ? null : "toggle";
    case "n":
    case "N":
      return "skip";
    case "r":
    case "R":
      return "reset";
    case "f":
    case "F":
      return "fullscreen";
    default:
      return null;
  }
}
