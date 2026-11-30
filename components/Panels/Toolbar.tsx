import { copy } from "@/lib/copy";

// 画面下部のツールバー。押したパネルを開き、もう一度押すと閉じる（同時に開くのは1つだけ）。

export type PanelName = "timer" | "settings";

type Props = {
  open: PanelName | null;
  panelIds: Record<PanelName, string>;
  onToggle: (name: PanelName) => void;
};

const ITEMS: PanelName[] = ["timer", "settings"];

export function Toolbar({ open, panelIds, onToggle }: Props) {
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
    </nav>
  );
}
