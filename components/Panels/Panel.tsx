import type { ReactNode } from "react";

// 下部のツールバーから開くパネルの外枠（プロトタイプの .panel）。
// 開いていないときは hidden にして、支援技術からも見えないようにする。

type Props = {
  id: string;
  title: string;
  open: boolean;
  children: ReactNode;
};

export function Panel({ id, title, open, children }: Props) {
  return (
    <section id={id} aria-label={title} hidden={!open} className="panel">
      <h2 className="panel-title">{title}</h2>
      {children}
    </section>
  );
}
