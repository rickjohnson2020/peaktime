import { copy } from "@/lib/copy";

// 画面下部のツールバー。押したパネルを開き、もう一度押すと閉じる（同時に開くのは1つだけ）。
// 全画面に対応したブラウザでは、全画面の切り替えボタンも出す。

export type PanelName = "timer" | "music" | "settings";

type Props = {
  open: PanelName | null;
  panelIds: Record<PanelName, string>;
  onToggle: (name: PanelName) => void;
  fullscreen: { supported: boolean; active: boolean; toggle: () => void };
};

const ITEMS: PanelName[] = ["timer", "music", "settings"];

export function Toolbar({ open, panelIds, onToggle, fullscreen }: Props) {
  return (
    <nav aria-label={copy.toolbar.label} className="flex justify-center gap-1.5 pt-3.5 pb-[18px]">
      {ITEMS.map((name) => (
        <button
          key={name}
          type="button"
          data-panel-toggle={name}
          className="toolbar-button"
          aria-expanded={open === name}
          aria-controls={panelIds[name]}
          onClick={() => onToggle(name)}
        >
          {copy.toolbar[name]}
        </button>
      ))}
      {fullscreen.supported && (
        <button
          type="button"
          className="toolbar-button"
          title={copy.toolbar.fullscreenHint}
          onClick={fullscreen.toggle}
        >
          {fullscreen.active ? copy.toolbar.exitFullscreen : copy.toolbar.fullscreen}
        </button>
      )}
    </nav>
  );
}
